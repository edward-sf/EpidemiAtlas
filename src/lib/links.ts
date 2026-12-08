export const stateUrl = (stateSlug: string) => `/atlas/${stateSlug}`;
export const countyUrl = (stateSlug: string, countySlug: string) => `/atlas/${stateSlug}/${countySlug}`;

export function exploreUrl(p: { metric?: string; state?: string; fips?: string }): string {
  const q = new URLSearchParams();
  for (const k of ['metric', 'state', 'fips'] as const) if (p[k]) q.set(k, p[k]);
  const s = q.toString();
  return s ? `/explore?${s}` : '/explore';
}
