import { cpSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test, vi } from 'vitest';
import { loadCatalog, loadCounties, loadMetricHeaders, loadStates } from '../../src/lib/data';

const root = process.env.DATA_ROOT!;
const tmps: string[] = [];
afterEach(() => {
  process.env.DATA_ROOT = root;
  tmps.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true }));
});

async function freshModule(mutate: (dir: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-'));
  tmps.push(dir);
  cpSync(root, dir, { recursive: true });
  mutate(dir);
  process.env.DATA_ROOT = dir;
  vi.resetModules();
  return import('../../src/lib/data');
}

test('loads the fixture', () => {
  const cat = loadCatalog();
  expect(cat.measures).toHaveLength(32);
  expect(loadStates().map((s) => s.fips)).toEqual(['09', '11', '21', '51']);
  expect(Object.keys(loadCounties('51').counties)).toEqual(['51013', '51059', '51600']);
  expect(loadMetricHeaders().diabetes.summary.county!.aa!.median).toBe(14.7);
});

test('counts the county figures that come from an earlier survey year', () => {
  expect(loadMetricHeaders().diabetes.earlier).toBe(2); // the two Kentucky counties; the Kentucky state row is not a county
});

test('every loaded file carries the catalog build_id', () => {
  const id = loadCatalog().build_id;
  for (const s of loadStates()) {
    expect(s.build_id).toBe(id);
    expect(loadCounties(s.fips).build_id).toBe(id);
  }
});

test('missing output names the fix', async () => {
  const mod = await freshModule((d) => rmSync(join(d, 'data/processed'), { recursive: true }));
  expect(() => mod.loadStates()).toThrow(/uv run pipeline build.*npm run build:fixture/s);
});

test('mixed builds are refused', async () => {
  const mod = await freshModule((d) => {
    const f = join(d, 'data/processed/states/51.json');
    writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), build_id: 'other' }));
  });
  expect(() => mod.loadStates()).toThrow(/Mixed data builds.*states\/51\.json/s);
});

test('a metrics file from another build is refused', async () => {
  const mod = await freshModule((d) => {
    const f = join(d, 'public/data/metrics/diabetes.json');
    writeFileSync(f, JSON.stringify({ ...JSON.parse(readFileSync(f, 'utf8')), build_id: 'other' }));
  });
  expect(() => mod.loadMetricHeaders()).toThrow(/Mixed data builds.*metrics\/diabetes\.json/s);
});
