// What the Data Explorer shows for an address: which places are in scope and pass the filters,
// which breaks are in use, and each place's fill. No DOM.
import { classIndex } from '../color-scales';
import type { Adj, JurisdictionsFile, Measure, MetricFile, MetricRow } from '../types';
import type { AdjParam, ExploreState, Level } from './url';

export interface Place {
  /** Position in jurisdictions.json, which is also the place's row in every metrics file. */
  index: number;
  fips: string;
  level: Level;
  name: string;
  namelsad: string;
  stateAbbr: string;
  slug: string;
  stateSlug: string;
  pop: number;
  nchs: number | null;
  /** [x, y, width, height] on the Albers map. */
  albers: [number, number, number, number];
}

export interface ExploreData { measure: Measure; places: Place[]; metric: MetricFile }

/** A ramp class 0 to 4; 'none' is no estimate (hatch); 'out' is outside the scope or filter (outline only). */
export type Fill = number | 'none' | 'out';

export interface MapView {
  /** Whose quintiles the classes are. */
  source: 'us-counties' | 'us-states' | 'state';
  breaks: number[] | null;
  /** The lowest and highest value behind the breaks. */
  span: [number, number] | null;
  /** One entry per place at the shown level, in file order. */
  fills: Map<string, Fill>;
}

export const adjKey = (a: AdjParam): Adj => (a === 'age' ? 'aa' : 'cr');

export function places(file: JurisdictionsFile): Place[] {
  return file.rows.map((r, index) => ({
    index, fips: r[0], level: r[1], name: r[2], namelsad: r[3], stateAbbr: r[4], slug: r[5], stateSlug: r[6], pop: r[7], nchs: r[8], albers: r[11],
  }));
}

/** The value in the active estimate type, or null unless the row is ok and holds a number. */
export function valueOf(row: MetricRow | undefined, adj: AdjParam): number | null {
  const v = row?.[adj === 'age' ? 0 : 3];
  return row?.[11] === 0 && typeof v === 'number' ? v : null;
}

/** Two decimals, an exact half going to the even digit: Python's round(), which the pipeline's breaks use. */
function round2(x: number): number {
  const scaled = x * 100;
  const floor = Math.floor(scaled);
  // Only a multiple of 1/8 can sit exactly on a half; anything else that looks like one is float noise.
  if (scaled - floor === 0.5 && Number.isInteger(x * 8)) return (floor % 2 === 0 ? floor : floor + 1) / 100;
  return Number(x.toFixed(2));
}

/**
 * The four cut points of five equal-count groups: numpy's linear-interpolation quantiles,
 * rounded to two decimals, as quantile_breaks in pipeline/stats.py.
 */
export function quintiles(values: number[]): number[] {
  const s = [...values].sort((a, b) => a - b);
  return [1, 2, 3, 4].map((i) => {
    const h = (s.length - 1) * (i / 5);
    const lo = Math.floor(h);
    const t = h - lo;
    const a = s[lo];
    const b = s[Math.min(lo + 1, s.length - 1)];
    return round2(t < 0.5 ? a + (b - a) * t : b - (b - a) * (1 - t));
  });
}

/** At the shown level and, with a state scope, in that state. */
/** Alaska and Hawaii are drawn as insets beside the Southwest. */
const INSET = new Set(['AK', 'HI']);

/**
 * Whether a place is left off the map of one state. An inset drawn beside a framed state would read as its
 * neighbour, and so would the mainland beside a framed inset. Real neighbours stay, as outlines.
 */
export function offMap(p: Pick<Place, 'stateAbbr'>, s: Pick<ExploreState, 'state'>): boolean {
  return s.state !== null && p.stateAbbr !== s.state && (INSET.has(p.stateAbbr) || INSET.has(s.state));
}

export function inScope(p: Place, s: ExploreState): boolean {
  return p.level === s.level && (!s.state || p.stateAbbr === s.state);
}

/** Passes the urban–rural and range filters. A place with no value fails every range. */
export function passes(p: Place, row: MetricRow | undefined, s: ExploreState): boolean {
  if (s.nchs.length && !(p.nchs !== null && s.nchs.includes(p.nchs))) return false;
  if (!s.range) return true;
  const value = valueOf(row, s.adj);
  if (value === null) return false;
  if (s.range.kind === 'v') return s.range.lo <= value && value <= s.range.hi;
  // The national percentile, even inside a state scope.
  const pct = row?.[s.adj === 'age' ? 6 : 7];
  return typeof pct === 'number' && s.range.lo <= pct && pct < s.range.hi;
}

export function mapView(s: ExploreState, d: ExploreData): MapView {
  const adj = adjKey(s.adj);
  const shown = d.places.filter((p) => p.level === s.level);
  const rows = d.metric.rows;

  let source: MapView['source'] = s.level === 'state' ? 'us-states' : 'us-counties';
  let breaks = d.metric.breaks[s.level]?.[adj]?.q5 ?? null;
  const summary = d.metric.summary[s.level]?.[adj];
  let span: [number, number] | null = breaks && summary ? [summary.min, summary.max] : null;

  if (s.state) {
    const own = shown.filter((p) => inScope(p, s)).map((p) => valueOf(rows[p.index], s.adj)).filter((v) => v !== null);
    // Fewer than five values cannot make five classes; the national classes stand in.
    if (own.length >= 5) {
      source = 'state';
      breaks = quintiles(own);
      span = [Math.min(...own), Math.max(...own)];
    }
  }

  const fills = new Map<string, Fill>();
  for (const p of shown) {
    const row = rows[p.index];
    const value = valueOf(row, s.adj);
    fills.set(p.fips, !inScope(p, s) || !passes(p, row, s) ? 'out' : value === null || !breaks ? 'none' : classIndex(value, breaks));
  }
  return { source, breaks, span, fills };
}
