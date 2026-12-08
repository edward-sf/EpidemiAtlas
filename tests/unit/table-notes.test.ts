import { expect, test } from 'vitest';
import { stateSentence, tableNotes } from '../../src/lib/table-notes';
import type { IndicatorRow, Measure, ModeStats } from '../../src/lib/types';

const measure = { id: 'stroke', polarity: 'adverse' } as Measure;
const stats = (value: number | null, n_ranked: number | null = 51): ModeStats =>
  ({ value, lo: value, hi: value, rank: value === null ? null : 3, n_ranked: value === null ? null : n_ranked, pct: value === null ? null : 40, vs_us: value === null ? null : 'above' });
const ok = (aa: number | null, cr: number | null, more: Partial<IndicatorRow> = {}): IndicatorRow =>
  ({ measure_id: 'stroke', status: 'ok', data_year: 2023, backfilled: false, aa: stats(aa), cr: stats(cr), ...more });
const gone = (status: 'missing' | 'not_published'): IndicatorRow =>
  ({ measure_id: 'stroke', status, data_year: null, backfilled: false, aa: null, cr: null });
const county = (items: { row?: IndicatorRow; stateRow?: IndicatorRow }[]) =>
  tableNotes({ level: 'county', fips: '32003', stateName: 'Nevada', items: items.map((i) => ({ measure, ...i })) });
const NOT_PUBLISHED = 'No state survey estimate published: the state survey did not publish this measure.';
const PLACE_AA = 'No age-adjusted estimate published: only the crude figure is published for this place and measure.';
const COUNTY_SOURCE = 'Source: CDC PLACES, county modeled estimates; BRFSS, state survey estimates.';

test('state table where every row ranks among 51', () => {
  const n = tableNotes({ level: 'state', fips: '51', stateName: 'Virginia', items: [{ measure, row: ok(3.1, 3.4) }, { measure, row: ok(5, 6) }] });
  expect(n.marked.find((m) => m.col === 'rank')!.text)
    .toBe('Rank among the 51 jurisdictions with an estimate (the states and the District of Columbia); 1st is the highest value.');
  const mixed = tableNotes({ level: 'state', fips: '51', stateName: 'Virginia', items: [{ measure, row: ok(3.1, 3.4) }, { measure, row: { ...ok(5, 6), aa: stats(5, 50) } }] });
  expect(mixed.marked.find((m) => m.col === 'rank')!.text)
    .toBe('Rank among jurisdictions with an estimate (the states and the District of Columbia); 1st is the highest value.');
  expect(n.source).toBe('Source: BRFSS, state survey estimates; CDC PLACES, US benchmark.');
});

test('county table whose state withholds the age-adjusted value (Nevada stroke)', () => {
  const stateRow = ok(null, 3.8);
  expect(stateSentence(stateRow, 'aa')).toBe('No age-adjusted estimate published');
  expect(stateSentence(stateRow, 'cr')).toBeNull();
  expect(stateSentence(undefined, 'aa')).toBe('No state survey estimate published');
  const n = county([{ row: ok(3.5, 3.9), stateRow }]);
  expect(n.general).toEqual(['No age-adjusted estimate published (State · BRFSS): the state survey publishes only the crude figure for this measure.']);
  expect(n.general).not.toContain(PLACE_AA);
  expect(n.general).not.toContain(NOT_PUBLISHED);
  expect(county([{ row: ok(3.5, null) }]).general).toEqual(['No crude estimate published: only the age-adjusted figure is published for this place and measure.']);
});

test('county row that withholds its own age-adjusted value', () => {
  expect(county([{ row: ok(null, 3.9), stateRow: ok(3, 3) }]).general).toEqual([PLACE_AA]);
  // In one row, a mode with no county value draws no strip, so the state's sentence is not shown there.
  expect(county([{ row: ok(null, 3.9), stateRow: ok(null, 3) }]).general).toEqual([PLACE_AA]);
  // Both rows trigger the same phrase in one table: both notes print.
  expect(county([{ row: ok(null, 3.9), stateRow: ok(3, null) }, { row: ok(4, 4), stateRow: ok(null, 3) }]).general).toEqual([
    PLACE_AA,
    'No age-adjusted estimate published (State · BRFSS): the state survey publishes only the crude figure for this measure.',
    'No crude estimate published (State · BRFSS): the state survey publishes only the age-adjusted figure for this measure.',
  ]);
});

test('county table whose state row is missing', () => {
  const n = county([{ row: ok(3.5, 3.9), stateRow: gone('missing') }]);
  expect(n.general).toEqual(['No estimate published (State · BRFSS): the state survey has no estimate for this measure.']);
  expect(n.general.some((g) => g.includes('CDC PLACES'))).toBe(false);
});

test('county table whose state row is not published', () => {
  const n = county([{ row: ok(3.5, 3.9), stateRow: gone('not_published') }]);
  expect(stateSentence(gone('not_published'), 'aa')).toBe('No state survey estimate published');
  expect(n.general).toEqual([NOT_PUBLISHED]);
});

test('county table with every row missing (Loving County)', () => {
  const n = county([{ row: gone('missing'), stateRow: ok(3, 3) }, { row: gone('missing'), stateRow: gone('not_published') }, {}]);
  expect(n.marked).toEqual([]);
  expect(n.key).toBe(false);
  expect(n.general).toEqual(['No estimate published: CDC PLACES has no estimate for this place and measure.']);
  expect(n.source).toBe(COUNTY_SOURCE);
});

test('one backfilled row adds the earlier-survey-year note', () => {
  const n = county([{ row: ok(3.5, 3.9, { backfilled: true, data_year: 2022 }), stateRow: ok(3, 3) }, { row: ok(4, 4), stateRow: ok(3, 3) }]);
  expect(n.marked.map((m) => m.col)).toEqual(['cmp', 'rank', 'pos', 'yr']);
  expect(n.marked.at(-1)!.text).toMatch(/^Earlier survey year: /);
  expect(n.key).toBe(true);
  expect(n.general).toEqual([]);
  expect(county([{ row: ok(4, 4), stateRow: ok(3, 3) }]).marked.map((m) => m.col)).toEqual(['cmp', 'rank', 'pos']);
});

test('a note about one estimate type names that type, so it can follow the switch', () => {
  const STATE_AA = 'No age-adjusted estimate published (State · BRFSS): the state survey publishes only the crude figure for this measure.';
  // Nevada stroke beside a row with no estimate at all: only the first note belongs to one estimate type.
  const n = county([{ row: ok(3.5, 3.9), stateRow: ok(null, 3.8) }, { row: gone('missing') }]);
  expect(n.general).toEqual(['No estimate published: CDC PLACES has no estimate for this place and measure.', STATE_AA]);
  expect(n.only).toEqual({ [STATE_AA]: 'aa' });
  expect(county([{ row: ok(3.5, null) }]).only).toEqual({ 'No crude estimate published: only the age-adjusted figure is published for this place and measure.': 'cr' });
  // The same sentence in both estimate types is not tied to either.
  expect(county([{ row: ok(3, 3), stateRow: ok(null, 3) }, { row: ok(3, 3), stateRow: gone('missing') }]).only).toEqual({ [STATE_AA]: 'aa' });
});

test('a measure the state survey does not publish is explained by the catalog reason', () => {
  const sleep = { id: 'short-sleep', polarity: 'adverse', state_not_published_reason: 'BRFSS Prevalence & Trends publishes no state table for short sleep duration.' } as Measure;
  const meds = { id: 'bp-medication', polarity: 'protective', state_not_published_reason: 'BRFSS Prevalence & Trends publishes no state table for blood pressure medication use.' } as Measure;
  const SLEEP = `No state survey estimate published: ${sleep.state_not_published_reason}`;
  const MEDS = `No state survey estimate published: ${meds.state_not_published_reason}`;
  const state = tableNotes({ level: 'state', fips: '51', stateName: 'Virginia', items: [
    { measure: sleep, row: gone('not_published') }, { measure: meds, row: gone('not_published') }, { measure, row: ok(3, 3) },
  ] });
  expect(state.general).toEqual([SLEEP, MEDS]);
  expect(state.only).toEqual({});
  const onCounty = tableNotes({ level: 'county', fips: '51059', stateName: 'Virginia', items: [{ measure: sleep, row: ok(3, 3), stateRow: gone('not_published') }] });
  expect(onCounty.general).toEqual([SLEEP]);
});
