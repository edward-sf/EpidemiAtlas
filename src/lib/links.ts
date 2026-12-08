import { exploreHref } from './explore/url';

export const stateUrl = (stateSlug: string) => `/atlas/${stateSlug}`;
export const countyUrl = (stateSlug: string, countySlug: string) => `/atlas/${stateSlug}/${countySlug}`;

/**
 * A canonical Data Explorer address: county level, age-adjusted, no filter.
 * `state` is a 2-letter code; `fips` must be a county in it. Nothing is validated here.
 */
export function exploreUrl(p: { metric: string; state?: string; fips?: string }): string {
  return exploreHref({ metric: p.metric, adj: 'age', level: 'county', state: p.state ?? null, nchs: [], range: null, fips: p.fips ?? null });
}
