import type { SearchIndex } from './types';
import { countyUrl, exploreUrl, stateUrl } from './links';

export interface PlaceHit { fips: string; label: string; sublabel: string; href: string }
export interface MeasureHit { id: string; label: string; href: string }

// Apostrophes are dropped, not spaced, so "obrien" finds O'Brien.
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** 0 equals, 1 prefix, 2 word prefix, 3 substring, 9 no match. Plain string ops only. */
function tier(q: string, ...names: string[]): number {
  let best = 9;
  for (const n of names) {
    const t = n === q ? 0 : n.startsWith(q) ? 1 : (' ' + n).includes(' ' + q) ? 2 : n.includes(q) ? 3 : 9;
    if (t < best) best = t;
  }
  return best;
}

export function buildSearcher(index: SearchIndex) {
  const stateSlug = new Map<string, string>();
  for (const p of index.places) if (p[0].length === 2) stateSlug.set(p[3], p[4]);
  const places = index.places.map((p) => ({
    p, name: norm(p[1]), lsad: norm(p[2]), abbr: p[3].toLowerCase(), state: p[0].length === 2,
  }));
  const measures = index.measures.map((m) => ({ m, names: [m.name, m.short_name, ...m.synonyms].map(norm) }));
  const stateNames = new Map(places.filter((x) => x.state).map((x) => [x.abbr, x.name]));

  return (query: string): { places: PlaceHit[]; measures: MeasureHit[] } => {
    const none = { places: [], measures: [] };
    const cut = query.lastIndexOf(',');
    const q = norm(cut < 0 ? query : query.slice(0, cut));
    const inState = cut < 0 ? '' : norm(query.slice(cut + 1));
    if (!q) return none;

    let hits: { p: (typeof places)[number]; t: number }[];
    if (/^[0-9]{1,5}$/.test(q) && cut < 0) {
      hits = places.filter((x) => x.p[0].startsWith(q)).map((p) => ({ p, t: 0 }));
      return { places: hits.slice(0, 8).map(({ p }) => placeHit(p.p)), measures: [] };
    }
    hits = [];
    for (const x of places) {
      if (inState && (stateNames.has(inState) ? x.abbr !== inState : !stateNames.get(x.abbr)?.startsWith(inState))) continue;
      const t = x.state && q.length === 2 && x.abbr === q ? 0 : tier(q, x.name, x.lsad);
      if (t < 9) hits.push({ p: x, t });
    }
    hits.sort((a, b) => a.t - b.t || +b.p.state - +a.p.state || b.p.p[5] - a.p.p[5]);

    const ms = measures
      .map((x, i) => ({ x, i, t: tier(q, ...x.names) }))
      .filter((h) => h.t < 9)
      .sort((a, b) => a.t - b.t || a.i - b.i);

    return {
      places: hits.slice(0, 8).map(({ p }) => placeHit(p.p)),
      measures: inState ? [] : ms.slice(0, 5).map(({ x }) => ({ id: x.m.id, label: x.m.name, href: exploreUrl({ metric: x.m.id }) })),
    };
  };

  function placeHit([fips, name, lsad, abbr, slug]: SearchIndex['places'][number]): PlaceHit {
    return fips.length === 2
      ? { fips, label: name, sublabel: `State · FIPS ${fips}`, href: stateUrl(slug) }
      : { fips, label: `${lsad}, ${abbr}`, sublabel: `County · FIPS ${fips}`, href: countyUrl(stateSlug.get(abbr) ?? '', slug) };
  }
}
