import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildSearcher, searchStatus } from '../../src/lib/search';
import type { SearchIndex } from '../../src/lib/types';

const index: SearchIndex = JSON.parse(readFileSync('fixtures/mini/public/data/search-index.json', 'utf8'));
const s = buildSearcher(index);
const fips = (q: string) => s(q).places.map((p) => p.fips);

describe('search', () => {
  it('ranks places by tier, then states first, then population', () => {
    expect(fips('fairfax')).toEqual(['51059', '51600']);
    expect(s('fairfax city').places[0]).toMatchObject({
      fips: '51600', label: 'Fairfax city, VA', sublabel: 'County · FIPS 51600', href: '/atlas/virginia/fairfax-city',
    });
    expect(fips('district of columbia')).toEqual(['11', '11001']);
    expect(s('va').places[0]).toMatchObject({ fips: '51', label: 'Virginia', sublabel: 'State · FIPS 51', href: '/atlas/virginia' });
  });
  it('matches FIPS prefixes in fips order', () => {
    expect(fips('51600')).toEqual(['51600']);
    expect(fips('51')).toEqual(['51', '51013', '51059', '51600']);
    expect(s('51').measures).toEqual([]);
  });
  it('restricts by state after a comma', () => {
    expect(fips('Jefferson, KY')).toEqual(['21111']);
    expect(fips('jefferson, virg')).toEqual([]);
  });
  it('reads a last word as the state when there is no comma', () => {
    expect(fips('fairfax va')).toEqual(['51059', '51600']);
    expect(fips('jefferson kentucky')).toEqual(['21111']);
    expect(fips('fairfax ky')).toEqual([]);
  });
  it('finds the District of Columbia as Washington', () => {
    expect(fips('Washington, DC')).toEqual(['11', '11001']);
    expect(fips('washington dc')).toEqual(['11', '11001']);
  });
  it('knows the names people type that the Census name does not contain', () => {
    const places: SearchIndex['places'] = [
      ['13', 'Georgia', 'Georgia', 'GA', 'georgia', 11000000, null],
      ['29', 'Missouri', 'Missouri', 'MO', 'missouri', 6200000, null],
      ['36', 'New York', 'New York', 'NY', 'new-york', 19600000, null],
      ['54', 'West Virginia', 'West Virginia', 'WV', 'west-virginia', 1770000, null],
      ['13089', 'DeKalb', 'DeKalb County', 'GA', 'dekalb-county', 760000, 1],
      ['29186', 'Ste. Genevieve', 'Ste. Genevieve County', 'MO', 'ste-genevieve-county', 18000, 6],
      ['29189', 'St. Louis', 'St. Louis County', 'MO', 'st-louis-county', 990000, 2],
      ['36047', 'Kings', 'Kings County', 'NY', 'kings-county', 2560000, 1],
      ['36061', 'New York', 'New York County', 'NY', 'new-york-county', 1600000, 1],
      ['54019', 'Fayette', 'Fayette County', 'WV', 'fayette-county', 39000, 6],
    ];
    const find = buildSearcher({ ...index, places, measures: [] });
    const got = (q: string) => find(q).places.map((p) => p.fips);
    expect(got('Saint Louis')).toEqual(['29189']);
    expect(got('sainte genevieve')).toEqual(['29186']);
    expect(got('De Kalb')).toEqual(['13089']);
    expect(got('New York City')).toEqual(['36047', '36061']);
    expect(got('nyc')).toEqual(['36047', '36061']);
    expect(got('Brooklyn')).toEqual(['36047']);
    expect(got('fayette west virginia')).toEqual(['54019']);
  });
  it('finds measures by name or synonym', () => {
    expect(s('BMI').measures[0]).toMatchObject({ id: 'obesity', href: '/explore?metric=obesity' });
    expect(s('blood sugar').measures[0].id).toBe('diabetes');
  });
  it('ignores diacritics and never throws', () => {
    const withAna: SearchIndex = { ...index, places: [...index.places, ['35013', 'Doña Ana', 'Doña Ana County', 'VA', 'dona-ana-county', 1, 1]] };
    expect(buildSearcher(withAna)('dona ana').places.map((p) => p.fips)).toEqual(['35013']);
    for (const q of ['', '   ', '(', '\\', 'Doña Ana', "O'Brien", 'St. Louis', 'x'.repeat(500)]) expect(() => s(q)).not.toThrow();
    expect(s('(').places).toEqual([]);
  });
  it('does not throw when a place has no state row', () => {
    const orphan: SearchIndex = { ...index, places: [...index.places, ['99001', 'Jefferson', 'Jefferson County', 'ZZ', 'jefferson-county', 1, 1]] };
    expect(() => buildSearcher(orphan)('jefferson, va')).not.toThrow();
  });
});

describe('state after a comma', () => {
  const P = (fips: string, name: string, lsad: string, abbr: string, slug: string, pop: number): SearchIndex['places'][number] =>
    [fips, name, lsad, abbr, slug, pop, fips.length === 2 ? null : 1];
  const synth = buildSearcher({
    ...index,
    places: [
      P('17', 'Illinois', 'Illinois', 'IL', 'illinois', 12_000_000),
      P('26', 'Michigan', 'Michigan', 'MI', 'michigan', 10_000_000),
      P('29', 'Missouri', 'Missouri', 'MO', 'missouri', 6_000_000),
      P('24', 'Maryland', 'Maryland', 'MD', 'maryland', 6_000_000),
      P('17031', 'Cook', 'Cook County', 'IL', 'cook-county', 5_000_000),
      P('26075', 'Jackson', 'Jackson County', 'MI', 'jackson-county', 160_000),
      P('29095', 'Jackson', 'Jackson County', 'MO', 'jackson-county', 700_000),
      P('24033', "Prince George's", "Prince George's County", 'MD', 'prince-georges-county', 950_000),
      P('19141', "O'Brien", "O'Brien County", 'IL', 'obrien-county', 14_000),
    ],
  });
  const f = (q: string) => synth(q).places.map((p) => p.fips);
  it('matches a state abbreviation exactly', () => {
    expect(f('Jackson, MI')).toEqual(['26075']);
    expect(f('jackson, mo')).toEqual(['29095']);
    expect(synth('Jackson, MI').places[0].href).toBe('/atlas/michigan/jackson-county');
    expect(f('Cook, IL')).toEqual(['17031']);
    expect(f('Cook, MI')).toEqual([]);
  });
  it('otherwise matches a state-name prefix', () => {
    expect(f('Jackson, mis')).toEqual(['29095']);
    expect(f('Jackson, m')).toEqual(['29095', '26075']);
    expect(f('Cook, ill')).toEqual(['17031']);
  });
  it('ignores apostrophes', () => {
    for (const q of ['prince georges', "Prince George's", 'Prince George’s County']) expect(f(q)).toEqual(['24033']);
    for (const q of ['obrien', "O'Brien", 'O’Brien']) expect(f(q)).toEqual(['19141']);
  });
});

describe('more matches than are shown', () => {
  // Eighteen counties share the name Clay; the list shows eight.
  const states = ['AL', 'AR', 'FL', 'GA', 'IL', 'IN', 'IA', 'KS', 'KY', 'MN', 'MS', 'MO', 'NE', 'NC', 'SD', 'TN', 'TX', 'WV'];
  const clay: SearchIndex = {
    ...index,
    places: [
      ...states.map((abbr, i): SearchIndex['places'][number] => [String(10 + i), `State ${abbr}`, `State ${abbr}`, abbr, `state-${abbr.toLowerCase()}`, 1000000, null]),
      ...states.map((abbr, i): SearchIndex['places'][number] => [`${10 + i}027`, 'Clay', 'Clay County', abbr, 'clay-county', 1000 * (i + 1), 6]),
    ],
  };
  const find = buildSearcher(clay);
  it('counts every match, not only the eight shown', () => {
    const r = find('clay');
    expect(r.places).toHaveLength(8);
    expect(r.placeTotal).toBe(18);
    expect(r.places[0].label).toBe('Clay County, WV'); // largest population first
    expect(find('clay, ga')).toMatchObject({ placeTotal: 1, places: [{ label: 'Clay County, GA' }] });
    expect(find('1').placeTotal).toBe(20); // FIPS prefix: ten states and ten counties begin with 1
    expect(find('zzz')).toMatchObject({ placeTotal: 0, places: [] });
  });
  it('says how many there are and how to narrow them', () => {
    expect(searchStatus(find('clay'), 'clay')).toBe('8 of 18 places, 0 indicators. Add a state to narrow the list, for example “clay,\u00a0wv”.');
    expect(searchStatus(find(' Clay '), ' Clay ')).toBe('8 of 18 places, 0 indicators. Add a state to narrow the list, for example “Clay,\u00a0wv”.');
    expect(searchStatus(find('clay, ga'), 'clay, ga')).toBe('1 place, 0 indicators');
    expect(searchStatus(find('1'), '1')).toBe('8 of 20 places, 0 indicators. Type more digits to narrow the list.');
    expect(searchStatus(find('state, '), 'state, ')).toBe('8 of 18 places, 0 indicators. Type more of the name to narrow the list.');
    expect(searchStatus(find('zzz'), 'zzz')).toBe('0 places, 0 indicators');
    expect(searchStatus(find(''), '  ')).toBe('');
  });
  it('keeps the plain count when nothing is cut', () => {
    expect(searchStatus(s('fairfax'), 'fairfax')).toBe('2 places, 0 indicators');
    expect(searchStatus(s('diabetes'), 'diabetes')).toBe('0 places, 1 indicator');
  });
});
