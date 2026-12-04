import { yearList } from './format';
import type { Catalog, IndicatorRow } from './types';

export const ACCESS_PLACEHOLDER = '[date copied]';

export function citation(p: { kind: 'state' | 'county'; catalog: Catalog; rows: IndicatorRow[]; title: string; url: string }): string {
  const ok = p.rows.filter((r) => r.status === 'ok' && r.data_year !== null);
  const years = ok.length ? ` (BRFSS ${yearList(ok.map((r) => r.data_year!))})` : '';
  let head: string;
  if (p.kind === 'state') {
    head = `Centers for Disease Control and Prevention. BRFSS Prevalence & Trends Data${years}.`;
  } else {
    const { places_primary: a, places_backfill: b } = p.catalog.sources;
    const releases = p.rows.some((r) => r.backfilled) ? `${a.label} and ${b.label} releases` : `${a.label} release`;
    head = `Centers for Disease Control and Prevention. PLACES: Local Data for Better Health, County Data, ${releases}${years}.`;
  }
  return `${head} Retrieved from EpidemiAtlas, ${p.title}, ${p.url}, data build ${p.catalog.build_id}, accessed ${ACCESS_PLACEHOLDER}.`;
}
