import { expect, test } from 'vitest';
import { sequentialAdverse, sequentialProtective } from '../../src/lib/color-scales';
import { fillFor, fit, rowIndex } from '../../src/lib/pulse';

const q5 = [13.82, 14.16, 15.92, 18.86];
// [aa_val, aa_lo, aa_hi, cr_val, cr_lo, cr_hi, aa_pct, cr_pct, aa_rank, cr_rank, yr_offset, status]
const row = (aa: number | null, status: number) => [aa, null, null, null, null, null, null, null, null, null, 0, status];

test('row index: states first, then counties by FIPS', () => {
  const idx = rowIndex(4, ['51059', '09110', '21067']);
  expect([idx.get('09110'), idx.get('21067'), idx.get('51059')]).toEqual([4, 5, 6]);
});

test('fill: ramp class for an ok value, null (hatch) otherwise', () => {
  expect(fillFor(row(13.82, 0), q5, 'adverse')).toBe(sequentialAdverse[0]);
  expect(fillFor(row(19.3, 0), q5, 'adverse')).toBe(sequentialAdverse[4]);
  expect(fillFor(row(15, 0), q5, 'protective')).toBe(sequentialProtective[2]);
  expect(fillFor(row(null, 0), q5, 'adverse')).toBeNull();
  expect(fillFor(row(15, 1), q5, 'adverse')).toBeNull();
  expect(fillFor(row(15, 2), q5, 'adverse')).toBeNull();
  expect(fillFor(undefined, q5, 'adverse')).toBeNull();
  expect(fillFor(row(15, 0), null, 'adverse')).toBeNull();
});

test('fit centres the box and keeps its aspect', () => {
  const f = fit([0, 0, 200, 100], 420, 420, 10);
  expect(f.k).toBe(2);
  expect([f.x(0), f.y(0), f.x(200), f.y(100)]).toEqual([10, 110, 410, 310]);
});
