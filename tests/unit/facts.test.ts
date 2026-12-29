import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { factCells, factFromRow, medianCounty } from '../../src/lib/facts';
import type { SearchIndex } from '../../src/lib/types';

const index: SearchIndex = JSON.parse(readFileSync('fixtures/mini/public/data/search-index.json', 'utf8'));
// aa_val, aa_lo, aa_hi, cr_val, cr_lo, cr_hi, aa_pct, cr_pct, aa_rank, cr_rank, yr_offset, status
const row = (yrOffset: number, status: number) => [16.1, 14.1, 18.4, 17, 15, 19, null, null, 4, 4, yrOffset, status];

describe('factFromRow', () => {
  it('reads the age-adjusted figure and its interval', () => {
    expect(factFromRow(row(0, 0), 2023)).toEqual({ value: 16.1, lo: 14.1, hi: 18.4, earlier: null });
  });
  it('names the survey year when the figure comes from an earlier one', () => {
    expect(factFromRow(row(-1, 0), 2023).earlier).toBe(2022);
  });
  it('has no figure when the row is not ok, is absent, or holds no age-adjusted value', () => {
    const none = { value: null, lo: null, hi: null, earlier: null };
    expect(factFromRow(row(0, 1), 2023)).toEqual(none);
    expect(factFromRow(undefined, 2023)).toEqual(none);
    expect(factFromRow([null, null, null, 17, 15, 19, null, null, null, 4, 0, 0], 2023)).toEqual(none);
  });
});

describe('factCells', () => {
  it('prints the figure and the interval', () => {
    expect(factCells({ value: 16.1, lo: 14.1, hi: 18.4, earlier: null })).toEqual({ value: '16.1%', interval: '14.1–18.4' });
  });
  it('says so in words when there is no estimate, never a zero or a dash', () => {
    expect(factCells({ value: null, lo: null, hi: null, earlier: null })).toEqual({ value: 'No estimate published', interval: '' });
  });
  it('says so when a figure has no interval', () => {
    expect(factCells({ value: 16.1, lo: null, hi: null, earlier: null })).toEqual({ value: '16.1%', interval: 'No interval published' });
  });
});

describe('medianCounty', () => {
  it('is the county in the middle by population, the lower of the two when the count is even', () => {
    expect(medianCounty(index.places)[0]).toBe('09170');
  });
  it('ignores states and breaks population ties by FIPS', () => {
    const p = (fips: string, pop: number) => [fips, 'n', 'n', 'XX', 's', pop, null] as SearchIndex['places'][number];
    expect(medianCounty([p('01', 9), p('01003', 5), p('01001', 5), p('01005', 7)])[0]).toBe('01003');
  });
});
