import { expect, test } from 'vitest';
import { countyUrl, exploreUrl, stateUrl } from '../../src/lib/links';

test('urls', () => {
  expect(stateUrl('virginia')).toBe('/atlas/virginia');
  expect(countyUrl('virginia', 'fairfax-city')).toBe('/atlas/virginia/fairfax-city');
  expect(exploreUrl({})).toBe('/explore');
  expect(exploreUrl({ fips: '51600', state: 'VA', metric: 'diabetes' }))
    .toBe('/explore?metric=diabetes&state=VA&fips=51600');
});
