// Pure parts of the Hub's label (Facts.astro): the page prints the first county at build time and the browser
// reprints it for another, both from the same public files, so both go through here.
import { pct } from './format';
import { NO_ESTIMATE } from './indicators';
import type { SearchPlace } from './types';

/** One county figure, age-adjusted. `earlier` is the survey year when it is not the measure's headline year. */
export interface Fact { value: number | null; lo: number | null; hi: number | null; earlier: number | null }

/** From a metrics row: aa_val, aa_lo, aa_hi, then seven more, then yr_offset and status (0 is ok). */
export function factFromRow(row: readonly (number | null)[] | undefined, dataYear: number): Fact {
  const [value, lo, hi] = row ?? [];
  if (!row || row[11] !== 0 || typeof value !== 'number') return { value: null, lo: null, hi: null, earlier: null };
  return { value, lo: lo ?? null, hi: hi ?? null, earlier: row[10] ? dataYear + row[10] : null };
}

/** With no estimate there is no interval either: the sentence takes both cells, so `interval` is empty. */
export function factCells(f: Fact): { value: string; interval: string } {
  if (f.value === null) return { value: NO_ESTIMATE, interval: '' };
  return { value: pct(f.value), interval: f.lo === null || f.hi === null ? 'No interval published' : `${f.lo.toFixed(1)}–${f.hi.toFixed(1)}` };
}

/** The county in the middle by population (the lower of the two when the count is even); ties go by FIPS. */
export function medianCounty(places: SearchPlace[]): SearchPlace {
  const counties = places.filter((p) => p[0].length === 5).sort((a, b) => a[5] - b[5] || a[0].localeCompare(b[0]));
  return counties[(counties.length - 1) >> 1];
}
