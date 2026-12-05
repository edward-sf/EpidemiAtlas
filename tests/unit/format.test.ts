import { expect, test } from 'vitest';
import { area, ci, int, NCHS_NAMES, ordinal, pct, peerNote, REGIONS, yearList } from '../../src/lib/format';
import type { Peer } from '../../src/lib/types';

test('number formatters', () => {
  expect(pct(14)).toBe('14.0%');
  expect(ci(12.5, 15.5)).toBe('95% CI 12.5–15.5');
  expect(int(8715698)).toBe('8,715,698');
  expect(area(567.6)).toBe('567.6 sq mi');
  expect(area(571051.64)).toBe('571,051.6 sq mi');
  expect(area(68.0)).toBe('68.0 sq mi');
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

test('peer note follows every peer basis', () => {
  const peer = (basis: Peer['basis']): Peer => ({ fips: '00000', namelsad: 'X County', state_abbr: 'XX', slug: 'x-county', state_slug: 'x', pop: 1, basis });
  const div = 'From the same Census division, because fewer than three comparable counties exist in Virginia.';
  expect(peerNote([], 'Virginia')).toBeNull();
  expect(peerNote([peer('state'), peer('state')], 'Virginia')).toBeNull();
  expect(peerNote([peer('state'), peer('division')], 'Virginia')).toBe('Includes counties from the same Census division, because fewer than three comparable counties exist in Virginia.');
  expect(peerNote([peer('division')], 'Virginia')).toBe(div);
  expect(peerNote([peer('nation'), peer('nation')], 'Virginia')).toBe('Large central metro counties nationwide.');
});
