import type { Peer } from './types';

export const pct = (n: number) => `${n.toFixed(1)}%`;
export const CI_PREFIX = '95% CI ';
export const ci = (lo: number, hi: number) => `${CI_PREFIX}${lo.toFixed(1)}–${hi.toFixed(1)}`;
export const int = (n: number) => n.toLocaleString('en-US');
export const area = (n: number) => `${n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} sq mi`;

export function ordinal(n: number): string {
  const r100 = n % 100;
  const suffix = r100 >= 11 && r100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${suffix}`;
}

/** Consecutive years collapse to a range; otherwise a comma list. */
export function yearList(years: number[]): string {
  const ys = [...new Set(years)].sort((a, b) => a - b);
  if (ys.length > 1 && ys.at(-1)! - ys[0] === ys.length - 1) return `${ys[0]}–${ys.at(-1)}`;
  return ys.join(', ');
}

export const NCHS_NAMES: Record<number, string> = {
  1: 'Large central metro',
  2: 'Large fringe metro',
  3: 'Medium metro',
  4: 'Small metro',
  5: 'Micropolitan',
  6: 'Noncore',
};

export const REGIONS = [
  { id: 'northeast', name: 'Northeast' },
  { id: 'midwest', name: 'Midwest' },
  { id: 'south', name: 'South' },
  { id: 'west', name: 'West' },
] as const;

/** Note above the peer list. Basis is per peer: a county with too few in-state peers gets division peers appended. */
export function peerNote(peers: Peer[], stateName: string): string | null {
  if (!peers.length || peers.every((p) => p.basis === 'state')) return null;
  if (peers.some((p) => p.basis === 'nation')) return 'Large central metro counties nationwide.';
  const why = `the same Census division, because fewer than three comparable counties exist in ${stateName}.`;
  return peers.every((p) => p.basis === 'division') ? `From ${why}` : `Includes counties from ${why}`;
}
