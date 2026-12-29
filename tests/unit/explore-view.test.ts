import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parseExplore, urlContext } from '../../src/lib/explore/url';
import { mapView, offMap, places, quintiles, type ExploreData, type Place } from '../../src/lib/explore/view';
import type { Catalog, JurisdictionsFile, MetricFile } from '../../src/lib/types';

const json = <T>(path: string): T => JSON.parse(readFileSync(`fixtures/mini/public/data/${path}`, 'utf8')) as T;
const catalog = json<Catalog>('catalog.json');
const jurisdictions = json<JurisdictionsFile>('geo/jurisdictions.json');
const diabetes = json<MetricFile>('metrics/diabetes.json');
const stroke = json<MetricFile>('metrics/stroke.json');
const ctx = urlContext(catalog.measures, jurisdictions);
const st = (href: string) => parseExplore(href, ctx);
const measure = (id: string) => catalog.measures.find((m) => m.id === id)!;
const data: ExploreData = { measure: measure('diabetes'), places: places(jurisdictions), metric: diabetes };
const strokeData: ExploreData = { ...data, measure: measure('stroke'), metric: stroke };

test('places follow file order', () => {
  const ps = places(jurisdictions);
  expect(ps.map((p) => p.fips).slice(0, 5)).toEqual(['09', '11', '21', '51', '09110']);
  expect(ps[4]).toMatchObject({ index: 4, level: 'county', stateAbbr: 'CT', nchs: 2, stateSlug: 'connecticut' });
});

test('quintiles match the pipeline', () => {
  expect(quintiles([9.8, 13.7, 14.0, 14.2, 15.2, 18.8, 18.9, 19.3])).toEqual(diabetes.breaks.county!.aa!.q5); // [13.82, 14.16, 15.92, 18.86]
  expect(quintiles([18.9, 9.8, 14.0, 13.7, 19.3, 14.2, 18.8, 15.2])).toEqual([13.82, 14.16, 15.92, 18.86]); // order does not matter
  expect(quintiles([10, 10, 10, 10, 10])).toEqual([10, 10, 10, 10]);
});

test('quintiles round an exact half to the even hundredth, as Python does', () => {
  // The first cut of [0, 0.625, 1, 1, 1] is 0.5; of [0, 0.15625, ...] it is 0.125 exactly, which Python rounds to 0.12.
  expect(quintiles([0, 0.15625, 1, 1, 1])[0]).toBe(0.12);
  expect(quintiles([0, 0.46875, 1, 1, 1])[0]).toBe(0.38); // 0.375 exactly
});

test('national county map', () => {
  const v = mapView(st('/explore?metric=diabetes'), data);
  expect(v.source).toBe('us-counties');
  expect(v.breaks).toEqual([13.82, 14.16, 15.92, 18.86]);
  expect(v.span).toEqual([9.8, 19.3]);
  expect(Object.fromEntries(v.fills)).toEqual({ '09110': 4, '09170': 2, '11001': 1, '21067': 0, '21111': 2, '51013': 3, '51059': 0, '51600': 4 });
});

test('state level fills states only', () => {
  const v = mapView(st('/explore?metric=diabetes&level=state'), data);
  expect(v.source).toBe('us-states');
  expect([...v.fills.keys()]).toEqual(['09', '11', '21', '51']);
  expect(v.breaks).toEqual([10.58, 10.94, 11.06, 12.7]);
  expect(v.span).toEqual([10.1, 15.1]);
  expect(Object.fromEntries(v.fills)).toEqual({ '09': 1, '11': 3, '21': 0, '51': 4 });
});

test('a scope with fewer than five valued counties keeps the national classes', () => {
  const v = mapView(st('/explore?metric=diabetes&state=VA'), data);
  expect(v.source).toBe('us-counties');
  expect(Object.fromEntries(v.fills)).toMatchObject({ '51013': 3, '51059': 0, '51600': 4, '21067': 'out', '11001': 'out' });
});

test('a scope with five valued counties uses its own quintiles', () => {
  // Synthetic: move all eight fixture counties into one state.
  const one = { ...data, places: data.places.map((p) => (p.level === 'county' ? { ...p, stateAbbr: 'VA' } : p)) };
  const v = mapView(st('/explore?metric=diabetes&state=VA'), one);
  expect(v.source).toBe('state');
  expect(v.breaks).toEqual([13.82, 14.16, 15.92, 18.86]);
  expect(v.span).toEqual([9.8, 19.3]);
});

test('filters', () => {
  const fills = (href: string) => [...mapView(st(href), data).fills].filter(([, f]) => f !== 'out').map(([k]) => k); // Map order, which is file order
  expect(fills('/explore?metric=diabetes&nchs=1')).toEqual(['11001', '21111', '51013']);
  expect(fills('/explore?metric=diabetes&range=q50_100')).toEqual(['09110', '09170', '51013', '51600']);
  expect(fills('/explore?metric=diabetes&range=q50_75')).toEqual(['09170', '51013']); // lo inclusive, hi exclusive
  expect(fills('/explore?metric=diabetes&range=v14_18.8')).toEqual(['09170', '11001', '21111', '51013']); // both ends inclusive
  expect(fills('/explore?metric=diabetes&adj=crude&range=v14_18.8')).toEqual(['09170', '11001', '21111', '51059']); // the range follows the estimate type
  expect(fills('/explore?metric=diabetes&level=state&range=v11_12')).toEqual(['11']);
});

test('filters never change the classes', () => {
  const v = mapView(st('/explore?metric=diabetes&nchs=1&range=q50_100'), data);
  expect(v.breaks).toEqual([13.82, 14.16, 15.92, 18.86]);
  expect(v.fills.get('51013')).toBe(3);
});

test('no estimate is hatched, and a range leaves it out', () => {
  expect(mapView(st('/explore?metric=stroke'), strokeData).fills.get('09170')).toBe('none');
  expect(mapView(st('/explore?metric=stroke&range=v0_100'), strokeData).fills.get('09170')).toBe('out');
  expect(mapView(st('/explore?metric=stroke&range=q0_50'), strokeData).fills.get('09170')).toBe('out');
  expect(mapView(st('/explore?metric=stroke&nchs=1'), strokeData).fills.get('09170')).toBe('out');
  expect(mapView(st('/explore?metric=stroke&nchs=3'), strokeData).fills.get('09170')).toBe('none');
});

test('an ok row with one estimate type missing is hatched in that type only', () => {
  const rows = diabetes.rows.map((r, i) => (i === 4 ? [r[0], r[1], r[2], null, null, null, r[6], null, r[8], null, r[10], 0] : r));
  const d = { ...data, metric: { ...diabetes, rows } };
  expect(mapView(st('/explore?metric=diabetes'), d).fills.get('09110')).toBe(4);
  expect(mapView(st('/explore?metric=diabetes&adj=crude'), d).fills.get('09110')).toBe('none');
  expect(mapView(st('/explore?metric=diabetes&adj=crude&range=v0_100'), d).fills.get('09110')).toBe('out');
});

test('a level with no breaks hatches every place in scope', () => {
  const d = { ...data, metric: { ...diabetes, breaks: { ...diabetes.breaks, county: null } } };
  const v = mapView(st('/explore?metric=diabetes'), d);
  expect(v.breaks).toBeNull();
  expect(v.span).toBeNull();
  expect(new Set(v.fills.values())).toEqual(new Set(['none']));
});

test('the Alaska and Hawaii insets are taken off the map of another state, and the mainland off theirs', () => {
  const county = (stateAbbr: string) => ({ level: 'county', stateAbbr }) as Place;
  const s = (state: string | null) => ({ ...st('/explore?metric=diabetes'), state });
  // The whole country: nothing is taken off.
  for (const abbr of ['AK', 'HI', 'TX']) expect(offMap(county(abbr), s(null))).toBe(false);
  // Texas framed: its neighbours stay as outlines, the insets drawn beside it do not.
  expect(offMap(county('TX'), s('TX'))).toBe(false);
  expect(offMap(county('OK'), s('TX'))).toBe(false);
  expect(offMap(county('AK'), s('TX'))).toBe(true);
  expect(offMap(county('HI'), s('TX'))).toBe(true);
  // Alaska framed: nothing drawn near its inset is a neighbour.
  expect(offMap(county('AK'), s('AK'))).toBe(false);
  expect(offMap(county('HI'), s('AK'))).toBe(true);
  expect(offMap(county('TX'), s('AK'))).toBe(true);
});
