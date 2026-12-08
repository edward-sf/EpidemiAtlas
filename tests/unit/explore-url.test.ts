import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { exploreHref, parseExplore, urlContext } from '../../src/lib/explore/url';
import type { Catalog, JurisdictionsFile } from '../../src/lib/types';

// The cases are written for the fixture, whatever DATA_ROOT says.
const json = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const catalog = json<Catalog>('fixtures/mini/public/data/catalog.json');
const jurisdictions = json<JurisdictionsFile>('fixtures/mini/public/data/geo/jurisdictions.json');
const cases = json<{ name: string; in: string; out: string }[]>('tests/explore-url/cases.json');
const ctx = urlContext(catalog.measures, jurisdictions);

test.each(cases)('$name', ({ in: input, out }) => {
  expect(exploreHref(parseExplore(input, ctx))).toBe(out);
});

test.each(cases)('canonical is a fixed point: $name', ({ out }) => {
  expect(exploreHref(parseExplore(out, ctx))).toBe(out);
});

test('parse gives typed values', () => {
  expect(parseExplore('/explore?metric=obesity&adj=crude&state=va&nchs=2,1&range=v12.50_20&fips=51013', ctx)).toEqual({
    metric: 'obesity', adj: 'crude', level: 'county', state: 'VA', nchs: [1, 2], range: { kind: 'v', lo: 12.5, hi: 20 }, fips: '51013',
  });
});

test('garbage never throws', () => {
  for (const s of ['', '?', '%', '?%E0%A4%A', '/explore?=&&&', '?range=q_&nchs=,,']) expect(exploreHref(parseExplore(s, ctx))).toBe('/explore?metric=diabetes');
});
