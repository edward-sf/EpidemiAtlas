import { expect, test } from 'vitest';
import { area, ci, int, NCHS_NAMES, ordinal, pct, REGIONS, yearList } from '../../src/lib/format';

test('number formatters', () => {
  expect(pct(14)).toBe('14.0%');
  expect(ci(12.5, 15.5)).toBe('95% CI 12.5–15.5');
  expect(int(8715698)).toBe('8,715,698');
  expect(area(567.6)).toBe('567.6 sq mi');
});
test('ordinal', () => {
  expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101, 111].map(ordinal)).toEqual(
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st', '111th']);
});
test('yearList', () => {
  expect(yearList([2023])).toBe('2023');
  expect(yearList([2023, 2021, 2022, 2022])).toBe('2021–2023');
  expect(yearList([2021, 2023])).toBe('2021, 2023');
});
test('lookup tables', () => {
  expect(NCHS_NAMES[1]).toBe('Large central metro');
  expect(NCHS_NAMES[6]).toBe('Noncore');
  expect(REGIONS.map((r) => r.id)).toEqual(['northeast', 'midwest', 'south', 'west']);
});
