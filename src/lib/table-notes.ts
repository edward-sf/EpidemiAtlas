// Notes under one Factbook indicator table. Pure: the component passes what it already holds.
import { modeView } from './indicators';
import type { Adj, IndicatorRow, Measure } from './types';

export type NoteCol = 'cmp' | 'rank' | 'pos' | 'yr';
export interface TableNotes {
  /** Numbered notes in column order; each is tied to a mark on its column head. */
  marked: { col: NoteCol; text: string }[];
  /** Whether any strip renders, so the key to its marks prints. */
  key: boolean;
  general: string[];
  source: string;
}

const ADJ: Adj[] = ['aa', 'cr'];
const NO_STATE = 'No state survey estimate published';

/** The state item in a county strip's key: the state row's own sentence for the mode, or null when it has a value. */
export function stateSentence(stateRow: IndicatorRow | undefined, adj: Adj): string | null {
  if (!stateRow) return NO_STATE;
  return modeView(stateRow, adj, { level: 'state', polarity: 'adverse', fips: '' }).empty;
}

// Each sentence a cell can show for the page's own row, with its explanation, in print order.
const EXPLAIN: [string, string][] = [
  ['No estimate published', 'CDC PLACES has no estimate for this place and measure.'],
  [NO_STATE, 'the state survey did not publish this measure.'],
  ['No age-adjusted estimate published', 'only the crude figure is published for this place and measure.'],
  ['No crude estimate published', 'only the age-adjusted figure is published for this place and measure.'],
];
// The same sentences after "State · BRFSS:" in a county strip key: the state's figure is missing, not this place's.
const EXPLAIN_STATE: [string, string][] = [
  ['No estimate published', 'No estimate published (State · BRFSS): the state survey has no estimate for this measure.'],
  [NO_STATE, `${NO_STATE}: the state survey did not publish this measure.`],
  ['No age-adjusted estimate published', 'No age-adjusted estimate published (State · BRFSS): the state survey publishes only the crude figure for this measure.'],
  ['No crude estimate published', 'No crude estimate published (State · BRFSS): the state survey publishes only the age-adjusted figure for this measure.'],
];

export function tableNotes(input: {
  level: 'state' | 'county';
  fips: string;
  stateName: string;
  /** The table's measures, each with this place's row and (county pages) the state's row. */
  items: { measure: Measure; row?: IndicatorRow; stateRow?: IndicatorRow }[];
}): TableNotes {
  const { level, fips, stateName, items } = input;
  const county = level === 'county';
  const shown = new Set<string>();
  const shownState = new Set<string>();
  const ranks = new Set<number>();
  let cmp = false, pos = false, yr = false;

  for (const { measure, row, stateRow } of items) {
    if (!row) { shown.add('No estimate published'); continue; }
    const views = ADJ.map((adj) => ({ adj, v: modeView(row, adj, { level, polarity: measure.polarity, fips }) }));
    if (row.status !== 'ok') { shown.add(views[0].v.empty!); continue; }
    if (row.backfilled) yr = true;
    for (const { adj, v } of views) {
      if (v.empty) { shown.add(v.empty); continue; }
      cmp = true; // a value always draws a strip
      if (v.rank) ranks.add(row[adj]!.n_ranked!); // a rank renders only with n_ranked
      if (v.percentile) pos = true;
      // The state's sentence is explained only when a state row says it; a page with no state row has nothing to explain.
      if (county && stateRow) {
        const s = stateSentence(stateRow, adj);
        if (s) shownState.add(s);
      }
    }
  }

  const rankText = county
    ? `Rank among ${stateName} counties with an estimate; 1st is the highest value.`
    : ranks.size === 1
      ? `Rank among the ${[...ranks][0]} jurisdictions with an estimate (the states and the District of Columbia); 1st is the highest value.`
      : 'Rank among jurisdictions with an estimate (the states and the District of Columbia); 1st is the highest value.';

  const marked: TableNotes['marked'] = [];
  if (cmp) marked.push({ col: 'cmp', text: 'Blue marks a figure on the favorable side of the US value and orange the unfavorable side; which side is favorable depends on the measure.' });
  if (ranks.size) marked.push({ col: 'rank', text: rankText });
  if (pos) marked.push({ col: 'pos', text: 'Share of US counties with a lower estimate.' });
  if (yr) marked.push({ col: 'yr', text: 'Earlier survey year: the primary survey year has no published estimate for this place, so the figure comes from the previous cycle.' });

  return {
    marked,
    key: cmp,
    general: [
      ...EXPLAIN.filter(([s]) => shown.has(s)).map(([s, why]) => `${s}: ${why}`),
      ...EXPLAIN_STATE.filter(([s]) => shownState.has(s)).map(([, note]) => note),
    ],
    source: county ? 'Source: CDC PLACES, county modeled estimates; BRFSS, state survey estimates.' : 'Source: BRFSS, state survey estimates; CDC PLACES, US benchmark.',
  };
}
