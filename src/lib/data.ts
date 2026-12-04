// Build-time only (Astro build and Vitest). The only module that reads DATA_ROOT or node:fs.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Catalog, CountiesFile, MetricHeader, StateFile } from './types';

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

export function loadCounties(stateFips: string): CountiesFile {
  let c = counties.get(stateFips);
  if (!c) counties.set(stateFips, (c = readProcessed<CountiesFile>(`counties/${stateFips}.json`)));
  return c;
}

export function loadMetricHeaders(): Record<string, MetricHeader> {
  return (headers ??= Object.fromEntries(
    loadCatalog().measures.map((m) => {
      const rel = `metrics/${m.id}.json`;
      const file = readJson<MetricHeader & { build_id: string }>(pub(rel));
      checkBuild(file, rel);
      const { breaks, summary } = file;
      return [m.id, { breaks, summary }];
    }),
  ));
}
