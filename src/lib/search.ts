import type { SearchIndex } from './types';
import { countyUrl, exploreUrl, stateUrl } from './links';

export interface PlaceHit { fips: string; label: string; sublabel: string; href: string }
export interface MeasureHit { id: string; label: string; href: string }

// Apostrophes are dropped, not spaced, so "obrien" finds O'Brien.
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bsaint(e?)\b/g, 'st$1');
const squash = (s: string) => s.replaceAll(' ', '');

// Names people type that the Census name does not contain.
const ALIAS: Record<string, string> = {
  '11': 'washington dc',
  '11001': 'washington dc',
  '36005': 'new york city nyc bronx',
  '36047': 'new york city nyc brooklyn',
  '36061': 'new york city nyc manhattan',
  '36081': 'new york city nyc queens',
  '36085': 'new york city nyc staten island',
};

/** 0 equals, 1 prefix, 2 word prefix, 3 substring or a prefix once spaces are ignored ("de kalb" finds DeKalb), 9 no match. */
function tier(q: string, ...names: string[]): number {
  let best = 9;
  for (const n of names) {
    const t = n === q ? 0 : n.startsWith(q) ? 1 : (' ' + n).includes(' ' + q) ? 2 : n.includes(q) ? 3 : 9;
    if (t < best) best = t;
  }
  if (best === 9 && names.some((n) => squash(n).startsWith(squash(q)))) best = 3;
  return best;
}

export function buildSearcher(index: SearchIndex) {
  const stateSlug = new Map<string, string>();
  for (const p of index.places) if (p[0].length === 2) stateSlug.set(p[3], p[4]);
  const places = index.places.map((p) => ({
    p, name: norm(p[1]), lsad: norm(p[2]), alias: ALIAS[p[0]] ?? '', abbr: p[3].toLowerCase(), state: p[0].length === 2,
  }));
  const measures = index.measures.map((m) => ({ m, names: [m.name, m.short_name, ...m.synonyms].map(norm) }));
  const stateNames = new Map(places.filter((x) => x.state).map((x) => [x.abbr, x.name]));

  return (query: string): { places: PlaceHit[]; measures: MeasureHit[] } => {
    const none = { places: [], measures: [] };
    const cut = query.lastIndexOf(',');
    const q = norm(cut < 0 ? query : query.slice(0, cut));
    const inState = cut < 0 ? '' : norm(query.slice(cut + 1));
    if (!q) return none;

    if (/^[0-9]{1,5}$/.test(q) && cut < 0) {
      return { places: places.filter((x) => x.p[0].startsWith(q)).slice(0, 8).map((x) => placeHit(x.p)), measures: [] };
    }
    const find = (q: string, inState: string) => {
      const found: { p: (typeof places)[number]; t: number }[] = [];
      for (const x of places) {
        if (inState && (stateNames.has(inState) ? x.abbr !== inState : !stateNames.get(x.abbr)?.startsWith(inState))) continue;
        const t = x.state && q.length === 2 && x.abbr === q ? 0 : tier(q, x.name, x.lsad, x.alias);
        if (t < 9) found.push({ p: x, t });
      }
      return found;
    };
    let hits = find(q, inState);
    // "fairfax va", "fayette west virginia": with no comma and no match, read the last word or words as the state.
    for (let i = q.lastIndexOf(' '); !hits.length && cut < 0 && i > 0; i = q.lastIndexOf(' ', i - 1)) hits = find(q.slice(0, i), q.slice(i + 1));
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
