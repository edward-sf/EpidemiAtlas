// Hand-written from schemas/*.schema.json. Keep in step with the schemas.
export type Adj = 'aa' | 'cr';
export type Status = 'ok' | 'missing' | 'not_published';
export type VsUs = 'above' | 'below' | 'similar';
export type Polarity = 'adverse' | 'protective';
export type Region = 'northeast' | 'midwest' | 'south' | 'west';

/** An `ok` row can still hold null values in one mode (CDC withholds some figures). */
export interface ModeStats {
  value: number | null;
  lo: number | null;
  hi: number | null;
  rank: number | null;
  n_ranked: number | null;
  /** County files only. */
  pct?: number | null;
  vs_us: VsUs | null;
}

export interface IndicatorRow {
  measure_id: string;
  status: Status;
  data_year: number | null;
  backfilled: boolean;
  aa: ModeStats | null;
  cr: ModeStats | null;
}

/** US benchmark as [value, lower limit, upper limit]. */
export type UsBenchmark = [number, number, number];

export interface Measure {
  id: string;
  places_measure_id: string;
  name: string;
  short_name: string;
  domain: string;
  unit: string;
  polarity: Polarity;
  default_flagship: boolean;
  description: string;
  methodology_note: string;
  data_year: number;
  state_published: boolean;
  state_not_published_reason: string | null;
  us: Record<Adj, UsBenchmark>;
}

export interface Domain {
  id: string;
  name: string;
  measure_ids: string[];
}

interface SourceLabel { label: string; dataset_id?: string }

export interface Catalog {
  build_id: string;
  synthetic: boolean;
  jurisdiction_count: number;
  counts: { states: number; counties: number; measures: number };
  sources: {
    places_primary: SourceLabel;
    places_backfill: SourceLabel;
    brfss_crude: { dataset_id: string };
    brfss_age_adjusted: { dataset_id: string };
    boundaries: SourceLabel;
    popest: SourceLabel;
    nchs: SourceLabel;
    adjacency: SourceLabel;
  };
  provenance: { places_us_row_derivation: string; places_us_row_derivation_url: string };
  domains: Domain[];
  measures: Measure[];
}

export interface StateCountyRow {
  fips: string;
  name: string;
  namelsad: string;
  slug: string;
  pop: number;
  nchs: number;
  /** Age-adjusted value per flagship measure id; null when absent. */
  flagship: Record<string, number | null>;
}

export interface StateFile {
  build_id: string;
  fips: string;
  name: string;
  abbr: string;
  slug: string;
  pop: number;
  land_area_sqmi: number;
  county_count: number;
  census_region: Region;
  census_division: number;
  /** Keyed '1'..'6'. */
  nchs_population: Record<string, number>;
  locator: { viewBox: string; focus: string; backdrop: string };
  indicators: IndicatorRow[];
  counties: StateCountyRow[];
}

export interface Neighbor {
  fips: string;
  namelsad: string;
  state_abbr: string;
  slug: string;
  state_slug: string;
  cross_state: boolean;
}

export interface Peer {
  fips: string;
  namelsad: string;
  state_abbr: string;
  slug: string;
  state_slug: string;
  pop: number;
  basis: 'state' | 'division' | 'nation';
}

export interface County {
  fips: string;
  name: string;
  namelsad: string;
  slug: string;
  state_fips: string;
  state_abbr: string;
  state_slug: string;
  pop: number;
  land_area_sqmi: number;
  nchs: number;
  indicators: IndicatorRow[];
  neighbors: Neighbor[];
  peers: Peer[];
}

export interface CountiesFile {
  build_id: string;
  state_fips: string;
  locator: { viewBox: string; paths: Record<string, string>; outside: Record<string, string> };
  counties: Record<string, County>;
}

export interface Summary { min: number; max: number; median: number; n_valid: number }

export interface MetricHeader {
  /** County rows whose figure comes from an earlier survey year than the measure's headline year. */
  earlier: number;
  breaks: {
    county: Record<Adj, { q5: number[]; q10: number[] } | null> | null;
    state: Record<Adj, { q5: number[] } | null> | null;
  };
  summary: {
    county: Record<Adj, Summary | null> | null;
    state: Record<Adj, Summary | null> | null;
  };
}

/** One places entry, positional: [fips, name, namelsad, state_abbr, slug, pop, nchs] (nchs null for states). */
export type SearchPlace = [string, string, string, string, string, number, number | null];

export interface SearchMeasure {
  id: string;
  name: string;
  short_name: string;
  domain: string;
  synonyms: string[];
}

export interface SearchIndex {
  build_id: string;
  columns: ['fips', 'name', 'namelsad', 'state_abbr', 'slug', 'pop', 'nchs'];
  places: SearchPlace[];
  measures: SearchMeasure[];
}

/** One row of geo/jurisdictions.json, positional: [fips, level, name, namelsad, state_abbr, slug, state_slug, pop, nchs, census_region, bbox, albers]. */
export type JurisdictionRow = [string, 'state' | 'county', string, string, string, string, string, number, number | null, Region, number[], [number, number, number, number]];

/** States first, then counties by FIPS. A row's position is also its row in every metrics file. */
export interface JurisdictionsFile {
  build_id: string;
  jurisdiction_count: number;
  columns: string[];
  rows: JurisdictionRow[];
}

/** A runtime metrics row, positional: [aa_val, aa_lo, aa_hi, cr_val, cr_lo, cr_hi, aa_pct, cr_pct, aa_rank, cr_rank, yr_offset, status]. Status is 0 ok, 1 missing, 2 not published. */
export type MetricRow = (number | null)[];

/** One public/data/metrics/<id>.json: a row per jurisdiction, in jurisdictions.json order. */
export interface MetricFile extends Omit<MetricHeader, 'earlier'> {
  build_id: string;
  jurisdiction_count: number;
  measure_id: string;
  data_year: number;
  columns: string[];
  rows: MetricRow[];
}
