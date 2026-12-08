import { expect, test } from 'vitest';
import { loadCounties, loadStates } from '../../src/lib/data';
import { ESTIMATE_LABEL, modeView, stripDomain, stripX, yearTag } from '../../src/lib/indicators';

const empty = { empty: expect.any(String), value: null, ci: null, rank: null, percentile: null, badge: null };

test('county row, backfilled', () => {
  const fayette = loadCounties('21').counties['21067'].indicators[0];
  expect(modeView(fayette, 'aa', { level: 'county', polarity: 'adverse', fips: '21067' })).toEqual({
    empty: null, value: '9.8%', ci: '95% CI 8.3–11.3', rank: '2nd highest of 2',
    percentile: 'Higher than 0% of US counties', badge: { label: 'Below US', tone: 'favorable' },
  });
  expect(yearTag(fayette)).toEqual({ year: '2022 survey', earlier: 'Earlier survey year (2022)' });
});

test('state row and polarity', () => {
  const va = loadStates()[3].indicators[0];
  const v = modeView(va, 'aa', { level: 'state', polarity: 'adverse', fips: '51' });
  expect(v).toMatchObject({ value: '15.1%', rank: '1st highest of 4', percentile: null, badge: { label: 'Above US', tone: 'unfavorable' } });
  expect(modeView(va, 'aa', { level: 'state', polarity: 'protective', fips: '51' }).badge!.tone).toBe('favorable');
});

test('District of Columbia', () => {
  const dc = loadCounties('11').counties['11001'].indicators[0];
  expect(modeView(dc, 'aa', { level: 'county', polarity: 'adverse', fips: '11001' }))
    .toMatchObject({ rank: '1 of 1 (District)', badge: { label: 'Similar to US', tone: 'neutral' } });
});

test('empty states carry no figures', () => {
  const sleep = loadStates()[3].indicators.find((r) => r.measure_id === 'short-sleep')!;
  expect(modeView(sleep, 'aa', { level: 'state', polarity: 'adverse', fips: '51' })).toEqual({ ...empty, empty: 'No state survey estimate published' });
  const stroke = loadCounties('09').counties['09170'].indicators.find((r) => r.measure_id === 'stroke')!;
  expect(modeView(stroke, 'cr', { level: 'county', polarity: 'adverse', fips: '09170' })).toEqual({ ...empty, empty: 'No estimate published' });
  expect(yearTag(stroke)).toBeNull();
});

test('one mode withheld', () => {
  const va = loadStates()[3].indicators[0];
  const withheld = { ...va, aa: { value: null, lo: null, hi: null, rank: null, n_ranked: null, vs_us: null } };
  expect(modeView(withheld, 'aa', { level: 'state', polarity: 'adverse', fips: '32' })).toEqual({ ...empty, empty: 'No age-adjusted estimate published' });
  expect(modeView(withheld, 'cr', { level: 'state', polarity: 'adverse', fips: '32' }).value).toBe('16.1%');
  expect(modeView({ ...withheld, cr: null }, 'cr', { level: 'state', polarity: 'adverse', fips: '32' }))
    .toEqual({ ...empty, empty: 'No crude estimate published' });
});

test('strip helpers', () => {
  expect(stripDomain({ min: 9.8, max: 19.3, median: 14.7, n_valid: 8 }, [14.0, 20.4])).toEqual([9, 21]);
  expect(stripDomain(null, [3.2, 7.5])).toEqual([3, 8]);
  expect(stripX(15, [9, 21])).toBe(50);
  expect(stripX(30, [9, 21])).toBe(100);
  expect(stripX(1, [9, 21])).toBe(0);
});

test('labels', () => {
  expect(ESTIMATE_LABEL.us).toBe('US · CDC PLACES');
});
