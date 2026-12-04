"""Live check that each Wave 1 measure's BRFSS mapping matches its PLACES measure.

A state's BRFSS survey estimate and the population-weighted average of that
state's county PLACES estimates describe the same thing, so they should sit
close together. A wrong question, age range or denominator moves them far apart.
"""

import statistics

import httpx

from pipeline.config import Config, Measure

MIN_STATES = 49  # crude: 51 less the two states that can miss a survey year
MIN_STATES_AA = 45  # age-adjusted: CDC also withholds single states with thin samples
MAX_MEDIAN_ABS_DIFF = 2.0  # percentage points
# ... and relative to the measure's typical state value, so that 2 points on a 4% measure
# cannot pass. Verified mappings sit at or below about 0.11; a wrong one was 0.58.
MAX_RELATIVE_DIFF = 0.15
PAGE = 50000


def _number(value) -> float | None:
    if value is None or value == "":
        return None
    return float(value)


def weighted_state_means(rows: list[dict]) -> dict[str, float]:
    """Average data_value per state, weighted by totalpop18plus."""
    weighted: dict[str, float] = {}
    weights: dict[str, float] = {}
    for row in rows:
        value = _number(row.get("data_value"))
        weight = _number(row.get("totalpop18plus"))
        if value is None or weight is None:
            continue
        state = row["stateabbr"]
        weighted[state] = weighted.get(state, 0.0) + value * weight
        weights[state] = weights.get(state, 0.0) + weight
    return {state: weighted[state] / weights[state] for state in weighted if weights[state] > 0}


def agreement(brfss_by_state: dict[str, float], county_mean_by_state: dict[str, float]) -> dict:
    """How far apart the two figures are over the states both have: in points, and relative to the measure."""
    common = sorted(set(brfss_by_state) & set(county_mean_by_state))
    if not common:
        return {"n_states": 0, "median_abs_diff": None, "median_state_value": None, "relative_diff": None}
    gap = round(statistics.median(abs(brfss_by_state[s] - county_mean_by_state[s]) for s in common), 2)
    typical = round(statistics.median(brfss_by_state[s] for s in common), 2)
    return {
        "n_states": len(common),
        "median_abs_diff": gap,
        "median_state_value": typical,
        "relative_diff": round(gap / typical, 3) if typical > 0 else None,
    }


def verdict(
    n_states_cr: int, n_states_aa: int, median_abs_diff: float | None, relative_diff: float | None
) -> str:
    """ "verified" needs enough states and a gap that is small both in points and for the measure's size."""
    if median_abs_diff is None or relative_diff is None:
        return "failed"
    enough = n_states_cr >= MIN_STATES and n_states_aa >= MIN_STATES_AA
    close = median_abs_diff <= MAX_MEDIAN_ABS_DIFF and relative_diff <= MAX_RELATIVE_DIFF
    return "verified" if enough and close else "failed"


def _get(client: httpx.Client, base: str, dataset_id: str, select: str, where: str) -> list[dict]:
    response = client.get(
        f"{base}/resource/{dataset_id}.json",
        params={"$select": select, "$where": where, "$limit": PAGE},
    )
    response.raise_for_status()
    return response.json()


def _brfss_values(
    client: httpx.Client, base: str, dataset_id: str, measure: Measure, year: int, states: set[str]
) -> dict[str, float]:
    ids = ",".join(f"'{q}'" for q in measure.brfss.question_ids)
    rows = _get(
        client,
        base,
        dataset_id,
        "locationabbr,data_value",
        f"year='{year}' AND break_out='Overall' AND questionid in ({ids}) "
        f"AND responseid='{measure.brfss.response_id}'",
    )
    values = {}
    for row in rows:
        value = _number(row.get("data_value"))
        if row["locationabbr"] in states and value is not None:
            values[row["locationabbr"]] = value
    return values


def check_measure(client: httpx.Client, cfg: Config, measure: Measure) -> dict:
    base = cfg.sources["socrata_base"]
    places = cfg.sources["places"]
    rows = _get(
        client,
        base,
        places["primary"]["dataset_id"],
        "stateabbr,year,data_value,totalpop18plus,locationid",
        f"measureid='{measure.places_measure_id}' AND data_value_type='Crude prevalence'",
    )
    us_rows = [r for r in rows if r["locationid"] == places["us_location_id"]]
    county_rows = [r for r in rows if r["locationid"] != places["us_location_id"]]
    years = sorted({int(r["year"]) for r in rows})
    result: dict = {
        "places_measure_id": measure.places_measure_id,
        "headline_year": years[0] if len(years) == 1 else None,
        "places_years": years,
        "places_county_rows": len(county_rows),
        "places_us_row": bool(us_rows),
    }
    if measure.brfss is None:
        result["verdict"] = "not_published"
        result["reason"] = measure.not_published_reason
        return result
    if result["headline_year"] is None:
        result["verdict"] = "failed"
        return result

    county_means = weighted_state_means(county_rows)
    states = set(county_means)
    crude = _brfss_values(
        client, base, cfg.sources["brfss"]["crude"]["dataset_id"], measure, years[0], states
    )
    adjusted_id = cfg.sources["brfss"]["age_adjusted"]["dataset_id"]
    adjusted = _brfss_values(client, base, adjusted_id, measure, years[0], states)
    gap = agreement(crude, county_means)
    result.update(
        n_states_cr=len(crude),
        n_states_aa=len(adjusted),
        states_without_crude=sorted(states - set(crude)),
        states_without_age_adjusted=sorted(states - set(adjusted)),
        median_abs_diff=gap["median_abs_diff"],
        median_state_value=gap["median_state_value"],
        relative_diff=gap["relative_diff"],
        verdict=verdict(len(crude), len(adjusted), gap["median_abs_diff"], gap["relative_diff"]),
    )
    return result


def run(cfg: Config, checked_on: str, client: httpx.Client | None = None) -> dict:
    """Check every measure against live data and return the report."""
    owns_client = client is None
    client = client or httpx.Client(timeout=120.0)
    try:
        measures = {m.id: check_measure(client, cfg, m) for m in cfg.measures}
    finally:
        if owns_client:
            client.close()
    return {
        "checked_on": checked_on,
        "places_primary": cfg.sources["places"]["primary"],
        "thresholds": {
            "min_states_crude": MIN_STATES,
            "min_states_age_adjusted": MIN_STATES_AA,
            "max_median_abs_diff": MAX_MEDIAN_ABS_DIFF,
            "max_relative_diff": MAX_RELATIVE_DIFF,
        },
        "not_published_count": sum(1 for m in measures.values() if m["verdict"] == "not_published"),
        "failed": sorted(k for k, m in measures.items() if m["verdict"] == "failed"),
        "measures": measures,
    }
