import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { sequentialAdverse } from '../../src/lib/color-scales';
import { caption, indicatorRow, legend, mapLabel, nRanked, pageTitle, readout, statusLine, tableRows, tableTitle, vsUs } from '../../src/lib/explore/text';
import { parseExplore, urlContext } from '../../src/lib/explore/url';
import { mapView, places, type ExploreData } from '../../src/lib/explore/view';
import { modeView } from '../../src/lib/indicators';
import type { Catalog, JurisdictionsFile, MetricFile } from '../../src/lib/types';

const json = <T>(path: string): T => JSON.parse(readFileSync(`fixtures/mini/public/data/${path}`, 'utf8')) as T;
const catalog = json<Catalog>('catalog.json');
const jurisdictions = json<JurisdictionsFile>('geo/jurisdictions.json');
const diabetes = json<MetricFile>('metrics/diabetes.json');
const stroke = json<MetricFile>('metrics/stroke.json');
const ctx = urlContext(catalog.measures, jurisdictions);
const st = (href: string) => parseExplore(href, ctx);
const measure = (id: string) => catalog.measures.find((m) => m.id === id)!;
const ps = places(jurisdictions);
const place = (fips: string) => ps.find((p) => p.fips === fips)!;
const data: ExploreData = { measure: measure('diabetes'), places: ps, metric: diabetes };
const strokeData: ExploreData = { measure: measure('stroke'), places: ps, metric: stroke };
// Synthetic: all eight fixture counties in one state, so a scope has five valued counties.
const oneState: ExploreData = { ...data, places: ps.map((p) => (p.level === 'county' ? { ...p, stateAbbr: 'VA' } : p)) };
// Synthetic: Capitol Planning Region (row 4) keeps its age-adjusted figure and loses its crude one.
const halfRows = diabetes.rows.map((r, i) => (i === 4 ? [r[0], r[1], r[2], null, null, null, r[6], null, r[8], null, r[10], 0] : r));
const half: ExploreData = { ...data, metric: { ...diabetes, rows: halfRows } };

test('vsUs', () => {
  expect(vsUs(9.8, 8.3, 11.3, 14.0)).toBe('below');
  expect(vsUs(14.2, 12.7, 15.7, 14.0)).toBe('similar');
  expect(vsUs(19.3, 17.8, 20.8, 14.0)).toBe('above');
  expect(vsUs(15, null, null, 14.0)).toBe('above');
  expect(vsUs(14, null, null, 14.0)).toBe('similar');
});

test('table rows, highest first', () => {
  const rows = tableRows(st('/explore?metric=diabetes'), data);
  expect(rows.map((r) => r.fips)).toEqual(['51600', '09110', '51013', '09170', '21111', '11001', '51059', '21067']);
  expect(rows[0]).toEqual({ fips: '51600', label: 'Fairfax city, VA', value: 19.3, valueText: '19.3%', ciText: '95% CI 17.8–20.8', pop: 25144, nchs: 'Large fringe metro', earlier: null });
  expect(rows[7].earlier).toBe('Earlier survey year (2022)');
});

test('table rows follow the estimate type, the scope and the filters', () => {
  expect(tableRows(st('/explore?metric=diabetes&adj=crude'), data)[0]).toMatchObject({ fips: '51600', valueText: '20.3%', ciText: '95% CI 18.8–21.8' });
  expect(tableRows(st('/explore?metric=diabetes&state=VA'), data).map((r) => r.fips)).toEqual(['51600', '51013', '51059']);
  expect(tableRows(st('/explore?metric=diabetes&state=VA&nchs=1'), data).map((r) => r.fips)).toEqual(['51013']);
});

test('sorting, with no-estimate rows last either way', () => {
  for (const sort of [{ key: 'value', dir: 'asc' }, { key: 'value', dir: 'desc' }, { key: 'place', dir: 'asc' }, { key: 'place', dir: 'desc' }, { key: 'pop', dir: 'desc' }] as const) {
    const rows = tableRows(st('/explore?metric=stroke'), strokeData, sort);
    expect(rows).toHaveLength(8);
    expect(rows.at(-1)).toMatchObject({ fips: '09170', value: null, valueText: 'No estimate published', ciText: null, earlier: null });
  }
  expect(tableRows(st('/explore?metric=stroke&range=v0_100'), strokeData).some((r) => r.fips === '09170')).toBe(false);
  expect(tableRows(st('/explore?metric=diabetes'), data, { key: 'place', dir: 'asc' })[0].label).toBe('Arlington County, VA');
  expect(tableRows(st('/explore?metric=diabetes'), data, { key: 'value', dir: 'asc' })[0].fips).toBe('21067');
  expect(tableRows(st('/explore?metric=diabetes'), data, { key: 'pop', dir: 'desc' })[0].fips).toBe('51059');
});

test('state rows', () => {
  const rows = tableRows(st('/explore?metric=diabetes&level=state'), data);
  expect(rows.map((r) => r.label)).toEqual(['Virginia', 'District of Columbia', 'Connecticut', 'Kentucky']);
  expect(rows[0].nchs).toBeNull();
  expect(rows[3].earlier).toBe('Earlier survey year (2022)');
});

const D = 'Diagnosed Diabetes';
test.each([
  {
    href: '/explore?metric=diabetes',
    status: 'Showing 8 counties.',
    caption: `Figure 1. ${D} by county, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.`,
    label: `County map of ${D}, age-adjusted`,
    title: `${D} · Data Explorer · EpidemiAtlas`,
    table: 'Table 1. US counties',
    source: 'Classes: quintiles of US counties',
  },
  {
    href: '/explore?metric=diabetes&nchs=1',
    status: 'Showing 3 of 8 counties.',
    caption: `Figure 1. ${D} by county, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.`,
    label: `County map of ${D}, age-adjusted`,
    title: `${D} · Data Explorer · EpidemiAtlas`,
    table: 'Table 1. US counties',
    source: 'Classes: quintiles of US counties',
  },
  {
    href: '/explore?metric=diabetes&state=VA',
    status: 'Showing 3 counties in Virginia.',
    caption: `Figure 1. ${D} by county in Virginia, age-adjusted, 2023 survey. Modeled Estimate · CDC PLACES.`,
    label: `County map of ${D}, age-adjusted, Virginia`,
    title: `${D} · Virginia · Data Explorer · EpidemiAtlas`,
    table: 'Table 1. Counties in Virginia',
    source: 'Classes: quintiles of US counties',
  },
  {
    href: '/explore?metric=diabetes&state=VA&nchs=1',
    status: 'Showing 1 of 3 counties in Virginia.',
    caption: `Figure 1. ${D} by county in Virginia, age-adjusted, 2023 survey. Modeled Estimate · CDC PLACES.`,
    label: `County map of ${D}, age-adjusted, Virginia`,
    title: `${D} · Virginia · Data Explorer · EpidemiAtlas`,
    table: 'Table 1. Counties in Virginia',
    source: 'Classes: quintiles of US counties',
  },
  {
    href: '/explore?metric=diabetes&adj=crude&state=VA',
    status: 'Showing 3 counties in Virginia.',
    caption: `Figure 1. ${D} by county in Virginia, crude, 2023 survey. Modeled Estimate · CDC PLACES.`,
    label: `County map of ${D}, crude, Virginia`,
    title: `${D} · Virginia · Data Explorer · EpidemiAtlas`,
    table: 'Table 1. Counties in Virginia',
    source: 'Classes: quintiles of US counties',
  },
  {
    href: '/explore?metric=diabetes&state=KY',
    status: 'Showing 2 counties in Kentucky.',
    caption: `Figure 1. ${D} by county in Kentucky, age-adjusted, 2023 survey; 2 counties use an earlier survey year. Modeled Estimate · CDC PLACES.`,
    label: `County map of ${D}, age-adjusted, Kentucky`,
    title: `${D} · Kentucky · Data Explorer · EpidemiAtlas`,
    table: 'Table 1. Counties in Kentucky',
    source: 'Classes: quintiles of US counties',
  },
  {
    href: '/explore?metric=diabetes&level=state',
    status: 'Showing 4 states (DC included).',
    caption: `Figure 1. ${D} by state, age-adjusted, 2023 survey; 1 state uses an earlier survey year. Survey Estimate · BRFSS.`,
    label: `State map of ${D}, age-adjusted`,
    title: `${D} · Data Explorer · EpidemiAtlas`,
    table: 'Table 1. States',
    source: 'Classes: quintiles of states',
  },
  {
    href: '/explore?metric=diabetes&level=state&range=v15_100',
    status: 'Showing 1 of 4 states (DC included).',
    caption: `Figure 1. ${D} by state, age-adjusted, 2023 survey; 1 state uses an earlier survey year. Survey Estimate · BRFSS.`,
    label: `State map of ${D}, age-adjusted`,
    title: `${D} · Data Explorer · EpidemiAtlas`,
    table: 'Table 1. States',
    source: 'Classes: quintiles of states',
  },
  {
    href: '/explore?metric=diabetes&state=DC',
    status: 'Showing 1 county in District of Columbia.',
    caption: `Figure 1. ${D} by county in District of Columbia, age-adjusted, 2023 survey. Modeled Estimate · CDC PLACES.`,
    label: `County map of ${D}, age-adjusted, District of Columbia`,
    title: `${D} · District of Columbia · Data Explorer · EpidemiAtlas`,
    table: 'Table 1. Counties in District of Columbia',
    source: 'Classes: quintiles of US counties',
  },
])('wording of $href', (c) => {
  const s = st(c.href);
  expect(statusLine(s, data)).toBe(c.status);
  expect(caption(s, data)).toBe(c.caption);
  expect(mapLabel(s, data)).toBe(c.label);
  expect(pageTitle(s, data)).toBe(c.title);
  expect(tableTitle(s, data)).toBe(c.table);
  expect(legend(s, data, mapView(s, data))!.source).toBe(c.source);
});

test('status line: one place, none, and thousands', () => {
  const dc = { ...data, places: ps.filter((p) => p.fips === '11' || p.fips === '11001') };
  expect(statusLine(st('/explore?metric=diabetes'), dc)).toBe('Showing 1 county.');
  expect(statusLine(st('/explore?metric=diabetes&range=v50_60'), data)).toBe('Showing 0 of 8 counties.');
  const many = { ...data, places: Array.from({ length: 3144 }, (_, i) => ({ ...place('51013'), index: 9, fips: String(10000 + i) })) };
  expect(statusLine(st('/explore?metric=diabetes'), many)).toBe('Showing 3,144 counties.');
});

test('a state with five valued counties names its own classes', () => {
  const s = st('/explore?metric=diabetes&state=VA');
  expect(legend(s, oneState, mapView(s, oneState))!.source).toBe('Classes: quintiles of counties in Virginia');
});

test('readout', () => {
  expect(readout(data, place('51600'), 'age')).toBe('Fairfax city, VA · 19.3% · population 25,144');
  expect(readout(data, place('51600'), 'crude')).toBe('Fairfax city, VA · 20.3% · population 25,144');
  expect(readout(strokeData, place('09170'), 'age')).toBe('South Central Connecticut Planning Region, CT · No estimate published · population 573,244');
  expect(readout(data, place('51'), 'age')).toBe('Virginia · 15.1% · population 8,715,698');
});

test('legend', () => {
  const s = st('/explore?metric=diabetes');
  const l = legend(s, data, mapView(s, data))!;
  expect(l.classes.map((c) => c.range)).toEqual(['9.8%–13.8%', '13.8%–14.2%', '14.2%–15.9%', '15.9%–18.9%', '18.9%–19.3%']);
  expect(l.classes.map((c) => c.color)).toEqual([...sequentialAdverse]);
  expect(l.showOut).toBe(false);
  for (const href of ['/explore?metric=diabetes&nchs=1', '/explore?metric=diabetes&state=VA', '/explore?metric=diabetes&range=q90_100', '/explore?metric=diabetes&level=state&range=v0_100']) {
    const f = st(href);
    expect(legend(f, data, mapView(f, data))!.showOut, href).toBe(true);
  }
  const none = { ...data, metric: { ...diabetes, breaks: { ...diabetes.breaks, county: null } } };
  expect(legend(s, none, mapView(s, none))).toBeNull();
});

test('an ok row with one estimate type missing', () => {
  expect(tableRows(st('/explore?metric=diabetes&adj=crude'), half).at(-1)).toMatchObject({ fips: '09110', value: null, valueText: 'No estimate published' });
  expect(indicatorRow(half, place('09110')).cr).toBeNull();
  expect(modeView(indicatorRow(half, place('09110')), 'cr', { level: 'county', polarity: 'adverse', fips: '09110' }).empty).toBe('No crude estimate published');
  expect(modeView(indicatorRow(half, place('09110')), 'aa', { level: 'county', polarity: 'adverse', fips: '09110' }).value).toBe('18.9%');
  expect(readout(half, place('09110'), 'crude')).toBe('Capitol Planning Region, CT · No estimate published · population 981,447');
});

test('ranked alongside', () => {
  expect(nRanked(data, place('21067'))).toEqual({ aa: 2, cr: 2 });
  expect(nRanked(data, place('51'))).toEqual({ aa: 4, cr: 4 });
  expect(nRanked(strokeData, place('09170'))).toEqual({ aa: null, cr: null });
  // Capitol has no crude rank; its one Connecticut neighbour is then ranked alone in crude.
  expect(nRanked(half, place('09110'))).toEqual({ aa: 2, cr: null });
  expect(nRanked(half, place('09170'))).toEqual({ aa: 2, cr: 1 });
});
