"""The runtime files the browser loads: catalog, search index, jurisdictions, metrics, map."""

from pathlib import Path

import polars as pl

from pipeline.config import Config
from pipeline.jsonio import write_json
from pipeline.model import ADJ, STATUS_CODE
from pipeline.places import PlacesData

JURISDICTION_COLUMNS = [
    "fips",
    "level",
    "name",
    "namelsad",
    "state_abbr",
    "slug",
    "state_slug",
    "pop",
    "nchs",
    "census_region",
    "bbox",
    "albers",
]
SEARCH_COLUMNS = ["fips", "name", "namelsad", "state_abbr", "slug", "pop", "nchs"]
METRIC_COLUMNS = [
    "aa_val",
    "aa_lo",
    "aa_hi",
    "cr_val",
    "cr_lo",
    "cr_hi",
    "aa_pct",
    "cr_pct",
    "aa_rank",
    "cr_rank",
    "yr_offset",
    "status",
]


def _sources(cfg: Config) -> dict:
    src = cfg.sources
    return {
        "places_primary": {k: src["places"]["primary"][k] for k in ("label", "dataset_id")},
        "places_backfill": {k: src["places"]["backfill"][k] for k in ("label", "dataset_id")},
        "brfss_crude": {"dataset_id": src["brfss"]["crude"]["dataset_id"]},
        "brfss_age_adjusted": {"dataset_id": src["brfss"]["age_adjusted"]["dataset_id"]},
        "boundaries": {"label": src["boundaries"]["label"]},
        "popest": {"label": src["popest"]["label"]},
        "nchs": {"label": src["nchs"]["label"]},
        "adjacency": {"label": src["adjacency"]["label"]},
    }


def catalog(cfg: Config, spine: pl.DataFrame, places: PlacesData, build_id: str) -> dict:
    levels = spine["level"].to_list()
    return {
        "build_id": build_id,
        "synthetic": bool(cfg.sources["synthetic"]),
        "jurisdiction_count": spine.height,
        "counts": {
            "states": levels.count("state"),
            "counties": levels.count("county"),
            "measures": len(cfg.measures),
        },
        "sources": _sources(cfg),
        "provenance": {
            "places_us_row_derivation": cfg.sources["places"]["us_row_derivation"],
            "places_us_row_derivation_url": cfg.sources["places"]["us_row_derivation_url"],
        },
        "domains": [
            {"id": d.id, "name": d.name, "measure_ids": [m.id for m in cfg.measures if m.domain == d.id]}
            for d in cfg.domains
        ],
        "measures": [
            {
                "id": m.id,
                "places_measure_id": m.places_measure_id,
                "name": m.name,
                "short_name": m.short_name,
                "domain": m.domain,
                "unit": m.unit,
                "polarity": m.polarity,
                "default_flagship": m.default_flagship,
                "description": m.description,
                "methodology_note": m.methodology_note,
                "data_year": places.headline_year[m.id],
                "state_published": m.brfss is not None,
                "state_not_published_reason": m.not_published_reason,
                "us": {adj: list(places.us[(m.id, adj)]) for adj in ADJ},
            }
            for m in cfg.measures
        ],
    }


def search_index(cfg: Config, spine: pl.DataFrame, build_id: str) -> dict:
    return {
        "build_id": build_id,
        "columns": SEARCH_COLUMNS,
        "places": [list(row) for row in spine.select(SEARCH_COLUMNS).iter_rows()],
        "measures": [
            {
                "id": m.id,
                "name": m.name,
                "short_name": m.short_name,
                "domain": m.domain,
                "synonyms": list(m.synonyms),
            }
            for m in cfg.measures
        ],
    }


def jurisdictions(spine: pl.DataFrame, bounds: dict, build_id: str) -> dict:
    plain = [c for c in JURISDICTION_COLUMNS if c not in ("bbox", "albers")]
    rows = []
    for record in spine.select(plain).iter_rows(named=True):
        box = bounds[record["fips"]]
        rows.append([record[c] for c in plain] + [box["bbox"], box["albers"]])
    return {
        "build_id": build_id,
        "jurisdiction_count": spine.height,
        "columns": JURISDICTION_COLUMNS,
        "rows": rows,
    }


def _metric_row(aa: dict, cr: dict, headline_year: int) -> list:
    if aa["status"] != "ok":
        return [None] * 11 + [STATUS_CODE[aa["status"]]]
    return [
        aa["value"],
        aa["lo"],
        aa["hi"],
        cr["value"],
        cr["lo"],
        cr["hi"],
        aa["pct"],
        cr["pct"],
        aa["rank"],
        cr["rank"],
        aa["data_year"] - headline_year,
        STATUS_CODE["ok"],
    ]


def metrics(
    cfg: Config, spine: pl.DataFrame, obs: pl.DataFrame, places: PlacesData, stats: dict, build_id: str
):
    """Yield (measure_id, document) for every measure; rows follow the jurisdiction index."""
    by_key = {(r["fips"], r["measure_id"], r["adj"]): r for r in obs.to_dicts()}
    order = spine["fips"].to_list()
    for measure in cfg.measures:
        headline = places.headline_year[measure.id]
        yield (
            measure.id,
            {
                "build_id": build_id,
                "jurisdiction_count": spine.height,
                "measure_id": measure.id,
                "data_year": headline,
                "estimate_family": {
                    "county": "places_modeled",
                    "state": "brfss_survey" if measure.brfss is not None else None,
                },
                "columns": METRIC_COLUMNS,
                "breaks": stats[measure.id]["breaks"],
                "summary": stats[measure.id]["summary"],
                "rows": [
                    _metric_row(by_key[(fips, measure.id, "aa")], by_key[(fips, measure.id, "cr")], headline)
                    for fips in order
                ],
            },
        )


def emit_public(
    out_dir: Path,
    cfg: Config,
    spine: pl.DataFrame,
    obs: pl.DataFrame,
    places: PlacesData,
    stats: dict,
    bounds: dict,
    topo: dict,
    build_id: str,
) -> None:
    data = Path(out_dir) / "public" / "data"
    write_json(data / "catalog.json", catalog(cfg, spine, places, build_id))
    write_json(data / "search-index.json", search_index(cfg, spine, build_id))
    write_json(data / "geo" / "jurisdictions.json", jurisdictions(spine, bounds, build_id))
    write_json(data / "geo" / "us-albers.topo.json", topo)
    for measure_id, document in metrics(cfg, spine, obs, places, stats, build_id):
        write_json(data / "metrics" / f"{measure_id}.json", document)
