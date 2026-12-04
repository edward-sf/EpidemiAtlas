export const pct = (n: number) => `${n.toFixed(1)}%`;
export const ci = (lo: number, hi: number) => `95% CI ${lo.toFixed(1)}–${hi.toFixed(1)}`;
export const int = (n: number) => n.toLocaleString('en-US');
export const area = (n: number) => `${n.toFixed(1)} sq mi`;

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
