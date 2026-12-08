import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';
import { exploreHref, parseExplore, urlContext } from '../../src/lib/explore/url';
import type { Catalog, JurisdictionsFile } from '../../src/lib/types';

const DIST = 'dist';
const DATA_ROOT = process.env.DATA_ROOT ?? 'fixtures/mini';

if (!existsSync(DIST)) throw new Error('dist/ not found: run a build first (npm run build:fixture, or DATA_ROOT=. npm run build).');

const catalog = JSON.parse(readFileSync(join(DATA_ROOT, 'public/data/catalog.json'), 'utf8')) as Catalog;
const jurisdictions = JSON.parse(readFileSync(join(DATA_ROOT, 'public/data/geo/jurisdictions.json'), 'utf8')) as JurisdictionsFile;
const { states, counties } = catalog.counts;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
  );
}
const read = (p: string) => readFileSync(p.startsWith(DIST) ? p : join(DIST, p), 'utf8');
const gz = (b: string | Buffer) => gzipSync(b).length;
const isFile = (p: string) => existsSync(p) && statSync(p).isFile();
// "/x" resolves to dist/x/index.html or dist/x; "/" to dist/index.html
const resolves = (p: string) => isFile(join(DIST, p, 'index.html')) || isFile(join(DIST, p));

const allFiles = walk(DIST);
const htmlFiles = allFiles.filter((f) => f.endsWith('.html'));
const jsFiles = allFiles.filter((f) => f.endsWith('.js'));

// Distinct scripts a page loads: external <script src> files, every file they import, and inline text, gzipped.
function scriptBytes(html: string): number {
  let total = 0;
  const seen = new Set<string>();
  const addFile = (file: string, from: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    expect(isFile(file), `script ${file} (from ${from}) exists`).toBe(true);
    const source = readFileSync(file, 'utf8');
    total += gz(source);
    // Static and dynamic imports of sibling chunks, as the bundler writes them.
    for (const m of source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["'](\.{1,2}\/[^"']+\.js)["']/g)) addFile(join(dirname(file), m[1]), file);
  };
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const [, attrs, body] = m;
    if (/type=["']?application\/ld\+json/i.test(attrs)) continue;
    const src = attrs.match(/\bsrc=["']?([^"'\s>]+)/i)?.[1];
    if (src) addFile(join(DIST, src.split(/[?#]/)[0]), 'the page');
    else if (!seen.has(body)) {
      seen.add(body);
      total += gz(body);
    }
  }
  return total;
}

describe('build acceptance', () => {
  test('one HTML page per jurisdiction plus four', () => {
    expect(htmlFiles).toHaveLength(states + counties + 4); // /, /atlas, /explore, 404
  });

  test('deployed file count is under 4,000', () => {
    expect(allFiles.length).toBeGreaterThan(0);
    expect(allFiles.length).toBeLessThan(4000);
  });

  test('no map or UI framework in the build', () => {
    expect(jsFiles.length).toBeGreaterThan(0);
    for (const f of jsFiles) expect(read(f), f).not.toMatch(/maplibre|pmtiles|react-dom/i);
  });

  test('script on every Factbook page is under 25 KB gzipped', () => {
    const pages = htmlFiles.filter((f) => relative(DIST, f).startsWith('atlas/'));
    expect(pages).toHaveLength(1 + states + counties);
    const bytes = pages.map((f) => scriptBytes(read(f)));
    console.log(`largest Factbook page script total: ${Math.max(...bytes)} bytes gzipped`);
    expect(Math.max(...bytes)).toBeLessThan(25 * 1024);
  });

  test('script on the Explorer page is under 25 KB gzipped', () => {
    const bytes = scriptBytes(read('explore/index.html'));
    console.log(`Explorer page script total: ${bytes} bytes gzipped`);
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(25 * 1024);
  });

  test('every internal link resolves', () => {
    let checked = 0;
    const broken: string[] = [];
    for (const f of htmlFiles) {
      for (const m of read(f).matchAll(/\bhref=["']?(\/[^"'\s>]*)/g)) {
        const p = m[1].split(/[?#]/)[0] || '/';
        checked++;
        if (!resolves(p)) broken.push(`${relative(DIST, f)} -> ${m[1]}`);
      }
    }
    console.log(`internal links checked: ${checked}`);
    expect(checked).toBeGreaterThan(0);
    expect(broken).toEqual([]);
  });

  test('every link to the Explorer is canonical', () => {
    const ctx = urlContext(catalog.measures, jurisdictions);
    const hrefs = htmlFiles.flatMap((f) =>
      [...read(f).matchAll(/\bhref=["']?(\/explore[^"'\s>]*)/g)].map((m) => m[1].replaceAll('&amp;', '&')),
    );
    expect(hrefs.length).toBeGreaterThan(0);
    // The bare /explore is the running head's section link, and nothing else.
    expect([...new Set(hrefs.filter((h) => h !== '/explore' && exploreHref(parseExplore(h, ctx)) !== h))]).toEqual([]);
  });

  test('every /atlas URL in the sitemap resolves', () => {
    const maps = allFiles.filter((f) => /sitemap-\d+\.xml$/.test(f));
    expect(maps.length).toBeGreaterThan(0);
    const locs = maps.flatMap((f) => [...read(f).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname));
    const atlasLocs = locs.filter((p) => p === '/atlas' || p.startsWith('/atlas/'));
    console.log(`/atlas sitemap entries: ${atlasLocs.length}`);
    expect(atlasLocs).toHaveLength(1 + states + counties);
    expect(atlasLocs.filter((p) => !resolves(p))).toEqual([]);
  });

  test('the synthetic-data notice appears on every page exactly when the data is synthetic', () => {
    const wrong = htmlFiles.filter((f) => read(f).includes('Synthetic test data') !== catalog.synthetic);
    expect(wrong.map((f) => relative(DIST, f))).toEqual([]);
  });

  // Real data reaches states the fixture does not; this reads every built page for the marks of a broken template.
  test('no page shows a broken value, a repeated id or a dead in-page link', () => {
    const problems: string[] = [];
    let idsSeen = 0;
    let anchorsSeen = 0;
    for (const f of htmlFiles) {
      const body = read(f).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
      const bad = body.replace(/<[^>]+>/g, '').match(/undefined|NaN|\[object Object\]|null%|Infinity|, survey|\(\)|BRFSS \)|, \./);
      if (bad) problems.push(`${relative(DIST, f)}: "${bad[0]}"`);
      const ids = new Set<string>();
      for (const [, id] of body.matchAll(/\sid="([^"]+)"/g)) {
        if (ids.has(id)) problems.push(`${relative(DIST, f)}: id "${id}" is used twice`);
        ids.add(id);
      }
      idsSeen += ids.size;
      for (const [, target] of body.matchAll(/\shref="#([^"]+)"/g)) {
        anchorsSeen++;
        if (!ids.has(target)) problems.push(`${relative(DIST, f)}: no element has the id #${target}`);
      }
    }
    expect(idsSeen).toBeGreaterThan(0);
    expect(anchorsSeen).toBeGreaterThan(0);
    expect(problems).toEqual([]);
  });

  test('robots.txt points at the sitemap', () => {
    expect(read('robots.txt')).toMatch(/^Sitemap: .+\/sitemap-index\.xml$/m);
  });
});
