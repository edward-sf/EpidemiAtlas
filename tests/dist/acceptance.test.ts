import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, test } from 'vitest';

const DIST = 'dist';
const DATA_ROOT = process.env.DATA_ROOT ?? 'fixtures/mini';

if (!existsSync(DIST)) throw new Error('dist/ not found: run a build first (npm run build:fixture, or DATA_ROOT=. npm run build).');

const catalog = JSON.parse(readFileSync(join(DATA_ROOT, 'public/data/catalog.json'), 'utf8')) as {
  synthetic: boolean;
  counts: { states: number; counties: number };
};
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

// Distinct scripts a page loads: external <script src> files plus inline text, gzipped.
function scriptBytes(html: string): number {
  let total = 0;
  const seen = new Set<string>();
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const [, attrs, body] = m;
    if (/type=["']?application\/ld\+json/i.test(attrs)) continue;
    const src = attrs.match(/\bsrc=["']?([^"'\s>]+)/i)?.[1];
    const key = src ?? body;
    if (seen.has(key)) continue;
    seen.add(key);
    if (src) {
      const file = join(DIST, src.split(/[?#]/)[0]);
      expect(isFile(file), `script ${src} exists`).toBe(true);
      total += gz(readFileSync(file));
    } else total += gz(body);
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

  test('robots.txt points at the sitemap', () => {
    expect(read('robots.txt')).toMatch(/^Sitemap: .+\/sitemap-index\.xml$/m);
  });
});
