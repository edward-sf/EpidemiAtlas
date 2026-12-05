// Pure parts of the Hub's county map (Pulse.astro), kept apart from the DOM so they can be tested.
import { classIndex, rampFor } from './color-scales';
import type { Polarity } from './types';

/** Metrics rows run states then counties by FIPS: a county's row is the state count plus its place among sorted county ids. */
export function rowIndex(stateCount: number, countyIds: string[]): Map<string, number> {
  return new Map([...countyIds].sort().map((id, i) => [id, stateCount + i]));
}

/** Ramp color for an ok row with an age-adjusted value; null means draw the missing hatch. */
export function fillFor(row: readonly unknown[] | undefined, q5: number[] | null | undefined, polarity: Polarity): string | null {
  const [aa, status] = [row?.[0], row?.[11]];
  if (!q5 || status !== 0 || typeof aa !== 'number') return null;
  return rampFor(polarity)[classIndex(aa, q5)];
}

/** Scale and offset that fit a [west, south, east, north] box (y grows downward) centred in a w by h area. */
export function fit([x0, y0, x1, y1]: number[], w: number, h: number, pad: number) {
  const k = Math.min((w - 2 * pad) / (x1 - x0), (h - 2 * pad) / (y1 - y0));
  const tx = (w - (x1 - x0) * k) / 2 - x0 * k;
  const ty = (h - (y1 - y0) * k) / 2 - y0 * k;
  return { k, x: (x: number) => x * k + tx, y: (y: number) => y * k + ty };
}
