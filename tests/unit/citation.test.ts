import { expect, test } from 'vitest';
import { ACCESS_PLACEHOLDER, citation } from '../../src/lib/citation';
import { loadCatalog, loadCounties, loadStates } from '../../src/lib/data';
import { yearList } from '../../src/lib/format';

const catalog = loadCatalog();
const tail = (title: string, url: string) => `Retrieved from EpidemiAtlas, ${title}, ${url}, data build ${catalog.build_id}, accessed [date copied].`;

test('county citation with backfill', () => {
  const ky = loadCounties('21').counties['21067'];
  const years = yearList(ky.indicators.map((r) => r.data_year!));
  expect(citation({ kind: 'county', catalog, rows: ky.indicators, title: 'Fayette County, Kentucky', url: 'https://x.test/atlas/kentucky/fayette-county' }))
    .toBe(`Centers for Disease Control and Prevention. PLACES: Local Data for Better Health, County Data, fixture-a and fixture-b releases (BRFSS ${years}). ${tail('Fayette County, Kentucky', 'https://x.test/atlas/kentucky/fayette-county')}`);
});

test('county citation without backfill', () => {
  const va = loadCounties('51').counties;
  const arl = Object.values(va).find((c) => c.indicators.every((r) => !r.backfilled))!;
  expect(citation({ kind: 'county', catalog, rows: arl.indicators, title: 'Arlington County, Virginia', url: 'https://x.test/a' }))
    .toContain('County Data, fixture-a release (BRFSS');
});

test('state citation', () => {
  const rows = loadStates()[3].indicators;
  const c = citation({ kind: 'state', catalog, rows, title: 'Virginia', url: 'https://x.test/atlas/virginia' });
  expect(c.startsWith('Centers for Disease Control and Prevention. BRFSS Prevalence & Trends Data (BRFSS ')).toBe(true);
  expect(c.endsWith(tail('Virginia', 'https://x.test/atlas/virginia'))).toBe(true);
});

test('placeholder', () => {
  expect(ACCESS_PLACEHOLDER).toBe('[date copied]');
});

test('no ok rows: the BRFSS year parenthetical is omitted', () => {
  const rows = loadStates()[3].indicators.map((r) => ({ ...r, status: 'missing' as const }));
  expect(citation({ kind: 'state', catalog, rows, title: 'Virginia', url: 'https://x.test/v' }))
    .toBe(`Centers for Disease Control and Prevention. BRFSS Prevalence & Trends Data. ${tail('Virginia', 'https://x.test/v')}`);
  expect(citation({ kind: 'county', catalog, rows, title: 'X County, Virginia', url: 'https://x.test/c' }))
    .toBe(`Centers for Disease Control and Prevention. PLACES: Local Data for Better Health, County Data, fixture-a release. ${tail('X County, Virginia', 'https://x.test/c')}`);
});
