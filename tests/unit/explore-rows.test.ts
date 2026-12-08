// The Explorer rebuilds each Atlas indicator row from the runtime files. This proves the two agree.
// It reads DATA_ROOT, so "DATA_ROOT=. npm test -- explore-rows" checks a real build as well as the fixture.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { indicatorRow } from '../../src/lib/explore/text';
import { places } from '../../src/lib/explore/view';
import type { Catalog, CountiesFile, IndicatorRow, JurisdictionsFile, MetricFile, StateFile } from '../../src/lib/types';

const root = process.env.DATA_ROOT ?? 'fixtures/mini';
const json = <T>(...p: string[]): T => JSON.parse(readFileSync(join(root, ...p), 'utf8')) as T;
const catalog = json<Catalog>('public/data/catalog.json');
const ps = places(json<JurisdictionsFile>('public/data/geo/jurisdictions.json'));

test('the runtime row equals the Atlas row, for every county and state and every measure', () => {
  const atlas = new Map<string, IndicatorRow[]>();
  for (const p of ps.filter((x) => x.level === 'state')) {
    atlas.set(p.fips, json<StateFile>('data/processed/states', `${p.fips}.json`).indicators);
    for (const c of Object.values(json<CountiesFile>('data/processed/counties', `${p.fips}.json`).counties)) atlas.set(c.fips, c.indicators);
  }
  let checked = 0;
  const wrong: string[] = [];
  for (const m of catalog.measures) {
    const d = { measure: m, places: ps, metric: json<MetricFile>('public/data/metrics', `${m.id}.json`) };
    for (const p of ps) {
      const expected = atlas.get(p.fips)!.find((r) => r.measure_id === m.id);
      checked++;
      try {
        expect(indicatorRow(d, p)).toEqual(expected);
      } catch {
        wrong.push(`${m.id} ${p.fips}: ${JSON.stringify(indicatorRow(d, p))} != ${JSON.stringify(expected)}`);
      }
    }
  }
  expect(checked).toBe(catalog.measures.length * catalog.jurisdiction_count);
  expect(wrong.slice(0, 5)).toEqual([]);
});
