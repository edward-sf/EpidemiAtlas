import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildSearcher } from '../../src/lib/search';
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
