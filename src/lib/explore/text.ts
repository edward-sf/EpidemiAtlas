// How a Data Explorer view reads: table rows, the place panel's figures, the status line,
// the caption, the legend and the page title. Wording and rounding come from format.ts and indicators.ts.
import { rampFor } from '../color-scales';
import { ci, int, NCHS_NAMES, pct } from '../format';
import { earlierYear, ESTIMATE_LABEL, NO_ESTIMATE } from '../indicators';
import type { Adj, IndicatorRow, ModeStats, Status, VsUs } from '../types';
import type { AdjParam, ExploreState } from './url';
import { inScope, passes, valueOf, type ExploreData, type MapView, type Place } from './view';

const STATUS: Status[] = ['ok', 'missing', 'not_published'];
const ADJ_WORD: Record<AdjParam, string> = { age: 'age-adjusted', crude: 'crude' };
const collator = new Intl.Collator('en');

/** The pipeline's rule (vs_us in pipeline/stats.py): similar when the interval contains the US value. */
export function vsUs(value: number, lo: number | null, hi: number | null, us: number): VsUs {
  const [low, high] = lo === null || hi === null ? [value, value] : [lo, hi];
  if (low <= us && us <= high) return 'similar';
  return value > us ? 'above' : 'below';
}

/** How many places are ranked alongside p: its state's counties, or all states. Null when p has no rank. */
export function nRanked(d: ExploreData, p: Place): Record<Adj, number | null> {
  const group = d.places.filter((o) => o.level === p.level && (p.level === 'state' || o.stateAbbr === p.stateAbbr));
  const count = (col: number) =>
    typeof d.metric.rows[p.index]?.[col] === 'number' ? group.filter((o) => typeof d.metric.rows[o.index]?.[col] === 'number').length : null;
  return { aa: count(8), cr: count(9) };
}

/** The runtime row in the Atlas's shape, so modeView and yearTag apply unchanged. */
export function indicatorRow(d: ExploreData, p: Place): IndicatorRow {
  const row = d.metric.rows[p.index];
  const status = STATUS[row?.[11] ?? 1] ?? 'missing';
  if (!row || status !== 'ok') return { measure_id: d.measure.id, status, data_year: null, backfilled: false, aa: null, cr: null };
  const n = nRanked(d, p);
  const mode = (adj: Adj): ModeStats | null => {
    const at = adj === 'aa' ? 0 : 3;
    const value = row[at];
    if (value === null) return null;
    const [lo, hi] = [row[at + 1], row[at + 2]];
    return {
      value, lo, hi,
      rank: row[adj === 'aa' ? 8 : 9],
      n_ranked: n[adj],
      // State files carry no percentile.
      ...(p.level === 'county' ? { pct: row[adj === 'aa' ? 6 : 7] } : {}),
      vs_us: vsUs(value, lo, hi, d.measure.us[adj][0]),
    };
  };
  const offset = row[10] ?? 0;
  return { measure_id: d.measure.id, status, data_year: d.metric.data_year + offset, backfilled: offset !== 0, aa: mode('aa'), cr: mode('cr') };
}

/** What a title or label needs: these read no figures, so they can be written while a measure's file is still loading. */
export type Named = Pick<ExploreData, 'measure' | 'places'>;

const stateName = (d: Named, abbr: string) => d.places.find((p) => p.level === 'state' && p.stateAbbr === abbr)?.name ?? abbr;
const placeLabel = (p: Place) => (p.level === 'county' ? `${p.namelsad}, ${p.stateAbbr}` : p.name);

export interface TableRow {
  fips: string;
  label: string;
  value: number | null;
  valueText: string;
  ciText: string | null;
  pop: number;
  nchs: string | null;
  earlier: string | null;
}
export interface Sort { key: 'value' | 'place' | 'pop'; dir: 'asc' | 'desc' }

/** Every in-scope place that passes the filters. Places with no value come last whatever the sort. */
export function tableRows(s: ExploreState, d: ExploreData, sort: Sort = { key: 'value', dir: 'desc' }): TableRow[] {
  const at = s.adj === 'age' ? 0 : 3;
  const out: TableRow[] = [];
  for (const p of d.places) {
    if (!inScope(p, s)) continue;
    const row = d.metric.rows[p.index];
    if (!passes(p, row, s)) continue;
    const value = valueOf(row, s.adj);
    const [lo, hi, offset] = [row?.[at + 1], row?.[at + 2], row?.[10]];
    out.push({
      fips: p.fips,
      label: placeLabel(p),
      value,
      valueText: value === null ? NO_ESTIMATE : pct(value),
      ciText: value !== null && typeof lo === 'number' && typeof hi === 'number' ? ci(lo, hi) : null,
      pop: p.pop,
      nchs: p.nchs === null ? null : NCHS_NAMES[p.nchs] ?? null,
      earlier: value !== null && offset ? earlierYear(d.metric.data_year + offset) : null,
    });
  }
  const sign = sort.dir === 'asc' ? 1 : -1;
  return out.sort((a, b) => {
    if (a.value === null || b.value === null) return a.value === b.value ? 0 : a.value === null ? 1 : -1;
    const c = sort.key === 'place' ? collator.compare(a.label, b.label) : sort.key === 'pop' ? a.pop - b.pop : a.value - b.value;
    return sign * c;
  });
}

export function tableTitle(s: ExploreState, d: Named): string {
  if (s.level === 'state') return 'Table 1. States';
  return s.state ? `Table 1. Counties in ${stateName(d, s.state)}` : 'Table 1. US counties';
}

/** "Showing 16 of 159 counties in Georgia." The counts are places in scope that pass the filters, over places in scope. */
export function statusLine(s: ExploreState, d: ExploreData): string {
  let total = 0;
  let shown = 0;
  for (const p of d.places) {
    if (!inScope(p, s)) continue;
    total++;
    if (passes(p, d.metric.rows[p.index], s)) shown++;
  }
  const count = shown === total ? int(total) : `${int(shown)} of ${int(total)}`;
  if (s.level === 'state') return `Showing ${count} ${total === 1 ? 'state' : 'states'} (DC included).`;
  return `Showing ${count} ${total === 1 ? 'county' : 'counties'}${s.state ? ` in ${stateName(d, s.state)}` : ''}.`;
}

/** The figure caption, in the Atlas's form. The earlier-year count covers the places in scope and ignores the filters. */
export function caption(s: ExploreState, d: ExploreData): string {
  const n = d.places.filter((p) => inScope(p, s) && valueOf(d.metric.rows[p.index], s.adj) !== null && d.metric.rows[p.index][10] !== 0).length;
  const one = s.level === 'state' ? 'state uses' : 'county uses';
  const many = s.level === 'state' ? 'states use' : 'counties use';
  const earlier = n ? `; ${int(n)} ${n === 1 ? one : many} an earlier survey year` : '';
  const by = s.level === 'state' ? 'by state' : `by county${s.state ? ` in ${stateName(d, s.state)}` : ''}`;
  return `Figure 1. ${d.measure.name} ${by}, ${ADJ_WORD[s.adj]}, ${d.metric.data_year} survey${earlier}. ${ESTIMATE_LABEL[s.level]}.`;
}

export function mapLabel(s: ExploreState, d: Named): string {
  return `${s.level === 'state' ? 'State' : 'County'} map of ${d.measure.name}, ${ADJ_WORD[s.adj]}${s.state ? `, ${stateName(d, s.state)}` : ''}`;
}

export function pageTitle(s: ExploreState, d: Named): string {
  return `${d.measure.name}${s.state ? ` · ${stateName(d, s.state)}` : ''} · Data Explorer · EpidemiAtlas`;
}

/** The line under the map for the place under the pointer. */
export function readout(d: ExploreData, p: Place, adj: AdjParam): string {
  const value = valueOf(d.metric.rows[p.index], adj);
  return `${placeLabel(p)} · ${value === null ? NO_ESTIMATE : pct(value)} · population ${int(p.pop)}`;
}

export interface Legend {
  /** Whose quintiles the classes are. */
  source: string;
  classes: { color: string; range: string }[];
  /** Whether some places are drawn as outlines only. */
  showOut: boolean;
}

export function legend(s: ExploreState, d: ExploreData, v: MapView): Legend | null {
  if (!v.breaks || !v.span) return null;
  const edges = [v.span[0], ...v.breaks, v.span[1]];
  const of = v.source === 'us-states' ? 'states' : v.source === 'state' && s.state ? `counties in ${stateName(d, s.state)}` : 'US counties';
  return {
    source: `Classes: quintiles of ${of}`,
    classes: rampFor(d.measure.polarity).map((color, i) => ({ color, range: `${pct(edges[i])}–${pct(edges[i + 1])}` })),
    showOut: Boolean(s.state || s.nchs.length || s.range),
  };
}
