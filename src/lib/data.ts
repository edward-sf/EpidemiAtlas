// Build-time only (Astro build and Vitest). The only module that reads DATA_ROOT or node:fs.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REGIONS } from './format';
import type { Catalog, CountiesFile, MetricHeader, SearchIndex, StateFile } from './types';

const root = () => process.env.DATA_ROOT ?? '.';
const pub = (...p: string[]) => join(root(), 'public/data', ...p);
const processed = (...p: string[]) => join(root(), 'data/processed', ...p);

function readJson<T>(file: string): T {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as T;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new Error(`No pipeline output under ${root()}. Run "uv run pipeline build", or use "npm run build:fixture".`);
    }
    throw e;
  }
}

/** Refuses a file whose build differs from the catalog's. */
function checkBuild(file: { build_id: string }, rel: string): void {
  const catalogId = loadCatalog().build_id;
  if (file.build_id !== catalogId) {
    throw new Error(`Mixed data builds: catalog.json is ${catalogId} but ${rel} is ${file.build_id}. Re-run "uv run pipeline build".`);
  }
}

function readProcessed<T extends { build_id: string }>(rel: string): T {
  const file = readJson<T>(processed(rel));
  checkBuild(file, rel);
  return file;
}

let catalog: Catalog | undefined;
let states: StateFile[] | undefined;
const counties = new Map<string, CountiesFile>();
let headers: Record<string, MetricHeader> | undefined;

export const loadCatalog = (): Catalog => (catalog ??= readJson<Catalog>(pub('catalog.json')));

export function loadStates(): StateFile[] {
  if (!states) {
    let names: string[];
    try {
      names = readdirSync(processed('states'));
    } catch {
      throw new Error(`No pipeline output under ${root()}. Run "uv run pipeline build", or use "npm run build:fixture".`);
    }
    states = names
      .filter((n) => n.endsWith('.json'))
      .map((n) => readProcessed<StateFile>(`states/${n}`))
      .sort((a, b) => a.fips.localeCompare(b.fips));
  }
  return states;
}

/** The Census regions that have states, each with its states by name. */
export function loadRegions() {
  return REGIONS.map((r) => ({
    ...r,
    states: loadStates().filter((s) => s.census_region === r.id).sort((a, b) => a.name.localeCompare(b.name)),
  })).filter((r) => r.states.length);
}

export function loadCounties(stateFips: string): CountiesFile {
  let c = counties.get(stateFips);
  if (!c) counties.set(stateFips, (c = readProcessed<CountiesFile>(`counties/${stateFips}.json`)));
  return c;
}

export function loadMetricHeaders(): Record<string, MetricHeader> {
  return (headers ??= Object.fromEntries(
    loadCatalog().measures.map((m) => {
      const rel = `metrics/${m.id}.json`;
      const file = readJson<Omit<MetricHeader, 'earlier'> & { build_id: string; columns: string[]; rows: (number | null)[][] }>(pub(rel));
      checkBuild(file, rel);
      const { breaks, summary, columns, rows } = file;
      const [offset, status] = ['yr_offset', 'status'].map((c) => columns.indexOf(c));
      // Rows run states then counties; status 0 is ok.
      const earlier = rows.slice(loadCatalog().counts.states).filter((r) => r[status] === 0 && r[offset] !== 0).length;
      return [m.id, { breaks, summary, earlier }];
    }),
  ));
}

/** The public search index. Its places run in metrics-row order: states, then counties by FIPS. */
export function loadSearchIndex(): SearchIndex {
  const file = readJson<SearchIndex>(pub('search-index.json'));
  checkBuild(file, 'search-index.json');
  return file;
}

/** One measure's rows from its public metrics file, one per search-index place. */
export function loadMetricRows(id: string): (number | null)[][] {
  const rel = `metrics/${id}.json`;
  const file = readJson<{ build_id: string; rows: (number | null)[][] }>(pub(rel));
  checkBuild(file, rel);
  return file.rows;
}
