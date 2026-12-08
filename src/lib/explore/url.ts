// The Data Explorer's address grammar: parse, canonicalize, serialize.
// Design: docs/specs/2026-12-07-data-explorer-design.md, Section 4. Cases: tests/explore-url/cases.json.
// No DOM and no Node, so the page and the build share it.
import type { JurisdictionsFile, Measure } from '../types';

export type AdjParam = 'age' | 'crude';
export type Level = 'county' | 'state';
export interface Range { kind: 'q' | 'v'; lo: number; hi: number }

/** `nchs: []` means no urban–rural filter. */
export interface ExploreState {
  metric: string;
  adj: AdjParam;
  level: Level;
  state: string | null;
  nchs: number[];
  range: Range | null;
  fips: string | null;
}

export interface UrlContext {
  defaultMetric: string;
  /** Every measure id, and whether it has state estimates. */
  statePublished: Map<string, boolean>;
  /** Every state and county FIPS, and its 2-letter state code. */
  stateOf: Map<string, string>;
}

const KEYS = ['metric', 'adj', 'level', 'state', 'nchs', 'range', 'fips'] as const;
type Key = (typeof KEYS)[number];

/** The first measure flagged default_flagship, else the first measure. */
export function defaultMetric(measures: Pick<Measure, 'id' | 'default_flagship'>[]): string {
  return (measures.find((m) => m.default_flagship) ?? measures[0])?.id ?? '';
}

export function urlContext(
  measures: Pick<Measure, 'id' | 'default_flagship' | 'state_published'>[],
  jurisdictions: JurisdictionsFile,
): UrlContext {
  return {
    defaultMetric: defaultMetric(measures),
    statePublished: new Map(measures.map((m) => [m.id, m.state_published])),
    stateOf: new Map(jurisdictions.rows.map((r) => [r[0], r[4]])),
  };
}

/** The first value of each known key. Unknown keys, and values that do not decode, are dropped. */
function firstValues(href: string): Partial<Record<Key, string>> {
  const noHash = href.split('#')[0];
  const at = noHash.indexOf('?');
  const query = at >= 0 ? noHash.slice(at + 1) : noHash.startsWith('/') ? '' : noHash;
  const seen = new Set<string>();
  const out: Partial<Record<Key, string>> = {};
  for (const pair of query.split('&')) {
    const eq = pair.indexOf('=');
    const key = eq >= 0 ? pair.slice(0, eq) : pair;
    if (!(KEYS as readonly string[]).includes(key) || seen.has(key)) continue;
    seen.add(key);
    try {
      out[key as Key] = decodeURIComponent(eq >= 0 ? pair.slice(eq + 1) : '');
    } catch {
      // A value that does not decode is a value that fails its row.
    }
  }
  return out;
}

/**
 * A decimal string as a whole number of tenths, rounded half up on its digits.
 * Working on the digits, not on a float, means every implementation rounds 12.45 the same way.
 */
function tenths(digits: string): number {
  const [whole, frac = ''] = digits.split('.');
  return Number(whole) * 10 + Number(frac[0] ?? 0) + (Number(frac[1] ?? 0) >= 5 ? 1 : 0);
}

function parseRange(raw: string | undefined): Range | null {
  if (!raw) return null;
  const q = /^q(\d+)_(\d+)$/.exec(raw);
  if (q) {
    const lo = Number(q[1]);
    const hi = Number(q[2]);
    if (!(lo < hi && hi <= 100) || (lo === 0 && hi === 100)) return null;
    return { kind: 'q', lo, hi };
  }
  const v = /^v(\d+(?:\.\d+)?)_(\d+(?:\.\d+)?)$/.exec(raw);
  if (v) {
    const lo = tenths(v[1]);
    const hi = tenths(v[2]);
    if (!(lo < hi && hi <= 1000)) return null;
    return { kind: 'v', lo: lo / 10, hi: hi / 10 };
  }
  return null;
}

/** Sorted, without repeats. Any member outside 1 to 6 drops the list; all six classes is no filter. */
function parseNchs(raw: string | undefined): number[] {
  if (!raw) return [];
  const parts = raw.split(',');
  if (!parts.every((p) => /^[1-6]$/.test(p))) return [];
  const classes = [...new Set(parts.map(Number))].sort((a, b) => a - b);
  return classes.length === 6 ? [] : classes;
}

/** Accepts "/explore?a=b", "?a=b" or "a=b". Never throws. */
export function parseExplore(href: string, ctx: UrlContext): ExploreState {
  const raw = firstValues(href);

  const metric = raw.metric !== undefined && ctx.statePublished.has(raw.metric) ? raw.metric : ctx.defaultMetric;
  const adj: AdjParam = raw.adj === 'crude' ? 'crude' : 'age';
  let level: Level = raw.level === 'state' ? 'state' : 'county';

  const abbr = raw.state?.toUpperCase();
  let state: string | null = null;
  if (abbr && /^[A-Z]{2}$/.test(abbr)) {
    for (const known of ctx.stateOf.values()) if (known === abbr) { state = abbr; break; }
  }

  let nchs = parseNchs(raw.nchs);
  let range = parseRange(raw.range);

  // Scope wins over level: a state-level map of one state shows nothing.
  if (state) level = 'county';
  if (level === 'state' && !ctx.statePublished.get(metric)) level = 'county';
  // States have no urban–rural class and no percentile.
  if (level === 'state') {
    nchs = [];
    if (range?.kind === 'q') range = null;
  }

  let fips: string | null = null;
  if (raw.fips && /^\d+$/.test(raw.fips) && raw.fips.length === (level === 'county' ? 5 : 2)) {
    const home = ctx.stateOf.get(raw.fips);
    if (home && (!state || home === state)) fips = raw.fips;
  }

  return { metric, adj, level, state, nchs, range, fips };
}

/**
 * The canonical address. Defaults are omitted; metric never is.
 * Trusts its input: parseExplore is the only validator.
 */
export function exploreHref(s: ExploreState): string {
  // Written by hand: URLSearchParams would encode the comma in nchs.
  let href = `/explore?metric=${s.metric}`;
  if (s.adj === 'crude') href += '&adj=crude';
  if (s.level === 'state') href += '&level=state';
  if (s.state) href += `&state=${s.state}`;
  if (s.nchs.length) href += `&nchs=${s.nchs.join(',')}`;
  if (s.range) href += `&range=${s.range.kind}${s.range.lo}_${s.range.hi}`;
  if (s.fips) href += `&fips=${s.fips}`;
  return href;
}
