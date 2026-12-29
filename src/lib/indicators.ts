import { ci, ordinal, pct } from './format';
import type { Adj, IndicatorRow, Polarity, Summary } from './types';

export type Tone = 'favorable' | 'unfavorable' | 'neutral';
export interface ModeView {
  empty: string | null;
  value: string | null;
  ci: string | null;
  rank: string | null;
  percentile: string | null;
  badge: { label: string; tone: Tone } | null;
}

export const ESTIMATE_LABEL = { county: 'Modeled Estimate · CDC PLACES', state: 'Survey Estimate · BRFSS', us: 'US · CDC PLACES' } as const;
export const NO_ESTIMATE = 'No estimate published';
/** Badge markers on a 10 by 10 box. The shape gives the direction (triangle up, triangle down, bar), so the badge never relies on color. */
export const BADGE_MARK: Record<string, string> = { 'Above US': 'M1 8h8L5 1z', 'Below US': 'M1 2h8L5 9z', 'Similar to US': 'M1 4h8v2H1z' };
export const earlierYear = (year: number | string) => `Earlier survey year (${year})`;

const NONE: ModeView = { empty: null, value: null, ci: null, rank: null, percentile: null, badge: null };

export function modeView(row: IndicatorRow, adj: Adj, ctx: { level: 'state' | 'county'; polarity: Polarity; fips: string }): ModeView {
  if (row.status === 'not_published') return { ...NONE, empty: 'No state survey estimate published' };
  if (row.status === 'missing') return { ...NONE, empty: NO_ESTIMATE };
  const m = row[adj];
  if (!m || m.value === null) return { ...NONE, empty: adj === 'aa' ? 'No age-adjusted estimate published' : 'No crude estimate published' };

  let rank: string | null = null;
  if (ctx.fips === '11001') rank = '1 of 1 (District)';
  else if (m.rank !== null && m.n_ranked !== null) rank = `${ordinal(m.rank)} highest of ${m.n_ranked}`;

  let badge: ModeView['badge'] = null;
  if (m.vs_us === 'similar') badge = { label: 'Similar to US', tone: 'neutral' };
  else if (m.vs_us) {
    const bad = (m.vs_us === 'above') === (ctx.polarity === 'adverse');
    badge = { label: m.vs_us === 'above' ? 'Above US' : 'Below US', tone: bad ? 'unfavorable' : 'favorable' };
  }

  return {
    empty: null,
    value: pct(m.value),
    ci: m.lo !== null && m.hi !== null ? ci(m.lo, m.hi) : null,
    rank,
    percentile: ctx.level === 'county' && m.pct != null ? `Higher than ${Math.round(m.pct)}% of US counties` : null,
    badge,
  };
}

export function yearTag(row: IndicatorRow): { year: string; earlier: string | null } | null {
  if (row.status !== 'ok' || row.data_year === null) return null;
  return { year: `${row.data_year} survey`, earlier: row.backfilled ? earlierYear(row.data_year) : null };
}

export function stripDomain(summary: Summary | null, markers: number[]): [number, number] {
  const all = [...markers, ...(summary ? [summary.min, summary.max] : [])];
  return [Math.floor(Math.min(...all)), Math.ceil(Math.max(...all))];
}

export function stripX(value: number, domain: [number, number]): number {
  const span = domain[1] - domain[0];
  if (span <= 0) return 50;
  const x = Math.min(100, Math.max(0, ((value - domain[0]) / span) * 100));
  return Math.round(x * 10) / 10;
}
