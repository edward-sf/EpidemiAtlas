"""Write the synthetic raw inputs the pipeline tests run against.

Four states and eight counties, in the same file formats as the real
downloads. Every number is made up by formula; none is real health data.

    uv run python tools/make_raw_mini.py [--out tests/raw_mini]

Values, with m = the measure's position in the catalog (0-based) and
base(f) = 10.0 + (int(f) % 97) / 10 + 0.5 * m, are documented in the plan
(Task 4) and worked in whole tenths here so no float rounding can creep in.
"""

import argparse
import json
from pathlib import Path

from pipeline.config import load_config

PLACES_HEADER = (
    "year,stateabbr,statedesc,locationname,datasource,category,measure,data_value_unit,data_value_type,"
    "data_value,data_value_footnote_symbol,data_value_footnote,low_confidence_limit,high_confidence_limit,"
    "totalpopulation,totalpop18plus,locationid,categoryid,measureid,datavaluetypeid,short_question_text,"
    "geolocation"
).split(",")
BRFSS_HEADER = (
    "year,locationabbr,locationdesc,class,topic,question,response,break_out,break_out_category,sample_size,"
    "data_value,confidence_limit_low,confidence_limit_high,display_order,data_value_unit,data_value_type,"
    "data_value_footnote_symbol,data_value_footnote,datasource,classid,topicid,locationid,breakoutid,"
    "breakoutcategoryid,questionid,responseid,geolocation"
).split(",")

# state fips -> (abbr, name, population, region, division)
STATES = {
    "09": ("CT", "Connecticut", 3617176, 1, 1),
    "11": ("DC", "District of Columbia", 678972, 3, 5),
    "21": ("KY", "Kentucky", 4526154, 3, 6),
    "51": ("VA", "Virginia", 8715698, 3, 5),
}
# fips, NAME, NAMELSAD, population, nchs, [west, south, east, north]
COUNTIES = [
    ("09110", "Capitol", "Capitol Planning Region", 981447, 2, [-72.9, 41.6, -72.3, 42.0]),
    ("09170", "South Central Connecticut", "South Central Connecticut Planning Region", 573244, 3,
     [-73.1, 41.2, -72.5, 41.6]),
    ("11001", "District of Columbia", "District of Columbia", 678972, 1, [-77.12, 38.80, -76.91, 38.99]),
    ("21067", "Fayette", "Fayette County", 320154, 3, [-84.7, 37.9, -84.3, 38.2]),
    ("21111", "Jefferson", "Jefferson County", 772144, 1, [-85.9, 38.0, -85.4, 38.4]),
    ("51013", "Arlington", "Arlington County", 234162, 1, [-77.17, 38.83, -77.12, 38.93]),
    ("51059", "Fairfax", "Fairfax County", 1141878, 2, [-77.50, 38.60, -77.17, 39.00]),
    ("51600", "Fairfax", "Fairfax city", 25144, 2, [-77.60, 38.80, -77.50, 38.90]),
]  # fmt: skip
TERRITORY = ("72001", "Adjuntas", "Adjuntas Municipio", 18020, 6, [-66.8, 18.1, -66.6, 18.3])
ADJACENT = [
    ("09110", "09170"),
    ("11001", "51013"),
    ("11001", "24031"),
    ("51013", "51059"),
    ("51059", "51600"),
    ("21067", "21111"),
]
OUTSIDE_NAMES = {"24031": "Montgomery County, MD"}

EVEN_YEAR = {"TEETHLOST", "DENTAL", "MAMMOUSE", "COLON_SCREEN", "SLEEP"}  # surveyed in 2022
ODD_YEAR_ONLY = {"BPHIGH", "HIGHCHOL", "CHOLSCREEN", "BPMED"}  # earlier survey is 2021
HEADLINE, EARLIER, EARLIEST = 2023, 2022, 2021
PLACES_TYPES = [("Age-adjusted prevalence", "AgeAdjPrv", 0), ("Crude prevalence", "CrdPrv", 10)]


def tenths(fips: str, m: int) -> int:
    return 100 + int(fips) % 97 + 5 * m


def fmt(value_tenths: int) -> str:
    return f"{value_tenths // 10}.{value_tenths % 10}"


def csv_line(header: list[str], row: dict) -> str:
    cells = []
    for column in header:
        cell = str(row.get(column, ""))
        cells.append(f'"{cell}"' if "," in cell else cell)
    return ",".join(cells)


def write_csv(path: Path, header: list[str], rows: list[dict]) -> None:
    path.write_text("\n".join([",".join(header)] + [csv_line(header, r) for r in rows]) + "\n")


def places_row(year, fips, name, state, measure_id, type_name, type_id, value, half_width, pop):
    abbr, state_name = (STATES[state][0], STATES[state][1]) if state else ("US", "United States")
    row = {
        "year": year,
        "stateabbr": abbr,
        "statedesc": state_name,
        "locationname": name,
        "datasource": "BRFSS",
        "data_value_unit": "%",
        "data_value_type": type_name,
        "totalpopulation": pop,
        "totalpop18plus": round(pop * 0.78),
        "locationid": fips,
        "measureid": measure_id,
        "datavaluetypeid": type_id,
    }
    if value is not None:
        row["data_value"] = fmt(value)
        row["low_confidence_limit"] = fmt(value - half_width)
        row["high_confidence_limit"] = fmt(value + half_width)
    return row


def places_primary(measures) -> list[dict]:
    rows = []
    for m, measure in enumerate(measures):
        pid = measure.places_measure_id
        year = EARLIER if pid in EVEN_YEAR else HEADLINE
        for fips, name, _, pop, _, _ in COUNTIES:
            if fips.startswith("21") and year == HEADLINE:
                continue  # Kentucky missed the headline survey year
            for type_name, type_id, extra in PLACES_TYPES:
                value = None if (fips, pid) == ("09170", "STROKE") else tenths(fips, m) + extra
                rows.append(places_row(year, fips, name, fips[:2], pid, type_name, type_id, value, 15, pop))
        us_pop = sum(s[2] for s in STATES.values())
        for type_name, type_id, extra in PLACES_TYPES:
            value = 140 + 5 * m + extra
            rows.append(places_row(year, "59", "", None, pid, type_name, type_id, value, 2, us_pop))
    for type_name, type_id, extra in PLACES_TYPES:  # a measure outside the catalog
        rows.append(
            places_row(
                HEADLINE, "51059", "Fairfax", "51", "FOODINSECU", type_name, type_id, 80 + extra, 15, 1141878
            )
        )
    return rows


def places_backfill(measures) -> list[dict]:
    rows = []
    for m, measure in enumerate(measures):
        pid = measure.places_measure_id
        year = EARLIEST if pid in ODD_YEAR_ONLY else EARLIER
        for fips, name, _, pop, _, _ in COUNTIES:
            if (fips, pid) == ("09170", "STROKE"):
                continue
            for type_name, type_id, extra in PLACES_TYPES:
                value = tenths(fips, m) - 20 + extra
                rows.append(places_row(year, fips, name, fips[:2], pid, type_name, type_id, value, 15, pop))
    return rows


def brfss_row(year, abbr, name, qid, rid, type_name, value, break_out="Overall"):
    return {
        "year": year,
        "locationabbr": abbr,
        "locationdesc": name,
        "break_out": break_out,
        "break_out_category": "Overall" if break_out == "Overall" else "Sex",
        "sample_size": 1000,
        "data_value": fmt(value),
        "confidence_limit_low": fmt(value - 10),
        "confidence_limit_high": fmt(value + 10),
        "data_value_unit": "%",
        "data_value_type": type_name,
        "datasource": "BRFSS",
        "questionid": qid,
        "responseid": rid,
    }


def brfss(measures, type_name: str, extra: int, with_medians: bool) -> list[dict]:
    rows = []
    for m, measure in enumerate(measures):
        if measure.brfss is None:
            continue
        pid = measure.places_measure_id
        headline = EARLIER if pid in EVEN_YEAR else HEADLINE
        first, last = measure.brfss.question_ids[0], measure.brfss.question_ids[-1]
        rid = measure.brfss.response_id
        other = "RESP046" if rid == "RESP054" else "RESP054"
        for state, (abbr, name, *_rest) in STATES.items():
            value = tenths(state, m) + extra
            if abbr == "KY" and headline == HEADLINE:
                year = EARLIEST if pid in ODD_YEAR_ONLY else EARLIER
                rows.append(brfss_row(year, abbr, name, last, rid, type_name, value - 20))
                rows.append(brfss_row(year, abbr, name, last, other, type_name, 500))
            else:
                rows.append(brfss_row(headline, abbr, name, first, rid, type_name, value))
                rows.append(brfss_row(headline, abbr, name, first, other, type_name, 500))
    # rows the loader must ignore
    rows.append(
        brfss_row(HEADLINE, "VA", "Virginia", "DIABETE4", "RESP046", type_name, 555, break_out="Male")
    )
    rows.append(brfss_row(HEADLINE, "PR", "Puerto Rico", "DIABETE4", "RESP046", type_name, 160 + extra))
    if with_medians:
        rows.append(
            brfss_row(
                HEADLINE,
                "US",
                "All States, DC and Territories (median) **",
                "DIABETE4",
                "RESP046",
                type_name,
                120,
            )
        )
        rows.append(
            brfss_row(HEADLINE, "UW", "All States and DC (median) **", "DIABETE4", "RESP046", type_name, 119)
        )
    return rows


def ring(box: list[float], others: list[list[float]]) -> list[list[float]]:
    """A rectangle's ring, with a vertex wherever a neighbour's corner touches one of its edges.

    Real Census shapes repeat the same vertices on both sides of a shared border; plain
    rectangles would not, and the map's shared-border logic depends on it.
    """
    w, s, e, n = box
    corners = [(w, s), (e, s), (e, n), (w, n)]
    touching = {(x, y) for ow, os_, oe, on in others for x in (ow, oe) for y in (os_, on)}
    out: list[list[float]] = []
    for (x0, y0), (x1, y1) in zip(corners, corners[1:] + corners[:1], strict=True):
        if y0 == y1:  # horizontal edge
            between = [p for p in touching if p[1] == y0 and min(x0, x1) < p[0] < max(x0, x1)]
            between.sort(key=lambda p: p[0], reverse=x1 < x0)
        else:  # vertical edge
            between = [p for p in touching if p[0] == x0 and min(y0, y1) < p[1] < max(y0, y1)]
            between.sort(key=lambda p: p[1], reverse=y1 < y0)
        out += [[x0, y0]] + [[x, y] for x, y in between]
    return out + [out[0]]


def boundaries() -> dict:
    features = []
    boxes = [c[5] for c in COUNTIES + [TERRITORY]]
    for fips, name, namelsad, _pop, _nchs, (w, s, e, n) in COUNTIES + [TERRITORY]:
        state = fips[:2]
        abbr, state_name = STATES[state][:2] if state in STATES else ("PR", "Puerto Rico")
        features.append(
            {
                "type": "Feature",
                "properties": {
                    "GEOID": fips,
                    "STATEFP": state,
                    "COUNTYFP": fips[2:],
                    "NAME": name,
                    "NAMELSAD": namelsad,
                    "STUSPS": abbr,
                    "STATE_NAME": state_name,
                    "ALAND": round((e - w) * (n - s) * 1e10),
                },
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [ring([w, s, e, n], [b for b in boxes if b != [w, s, e, n]])],
                },
            }
        )
    return {"type": "FeatureCollection", "features": features}


def popest() -> str:
    lines = ["SUMLEV,REGION,DIVISION,STATE,COUNTY,STNAME,CTYNAME,POPESTIMATE2023"]
    for state, (_abbr, name, pop, region, division) in STATES.items():
        lines.append(f"040,{region},{division},{state},000,{name},{name},{pop}")
        for fips, _n, namelsad, cpop, _nchs, _box in COUNTIES:
            if fips[:2] == state:
                lines.append(f"050,{region},{division},{state},{fips[2:]},{name},{namelsad},{cpop}")
    lines.append(f"050,X,X,72,001,Puerto Rico,{TERRITORY[2]},{TERRITORY[3]}")
    return "\n".join(lines) + "\n"


def adjacency() -> str:
    names = {f: f"{namelsad}, {STATES[f[:2]][0]}" for f, _n, namelsad, *_ in COUNTIES} | OUTSIDE_NAMES
    pairs = {(f, f) for f in names}
    for a, b in ADJACENT:
        pairs |= {(a, b), (b, a)}
    lines = ["County Name|County GEOID|Neighbor Name|Neighbor GEOID"]
    lines += [f"{names[a]}|{a}|{names[b]}|{b}" for a, b in sorted(pairs)]
    return "\n".join(lines) + "\n"


SOURCES_YAML = """\
# Synthetic inputs for tests. Same keys as pipeline/config/sources.yaml; nothing here is downloaded.
synthetic: true
socrata_base: ""
places:
  primary:  {label: "fixture-a", dataset_id: "", filename: places_primary.csv}
  backfill: {label: "fixture-b", dataset_id: "", filename: places_backfill.csv}
  us_location_id: "59"
  us_row_derivation: "Synthetic fixture value."
  us_row_derivation_url: ""
brfss:
  crude:        {dataset_id: "", filename: brfss_crude.csv}
  age_adjusted: {dataset_id: "", filename: brfss_age_adjusted.csv}
  years: [2020, 2021, 2022, 2023]
  max_fallback_years: 2
boundaries: {label: "fixture", url: "", filename: cb_county.geojson}
popest: {label: "fixture", year: 2023, url: "", filename: popest.csv}
adjacency: {label: "fixture", url: "", filename: county_adjacency.txt}
nchs: {label: "fixture", url: "", filename: nchs.csv, fips_column: fips, code_column: code}
"""


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, default=Path("tests/raw_mini"))
    out = parser.parse_args().out
    out.mkdir(parents=True, exist_ok=True)
    measures = load_config().measures

    (out / "sources.yaml").write_text(SOURCES_YAML)
    write_csv(out / "places_primary.csv", PLACES_HEADER, places_primary(measures))
    write_csv(out / "places_backfill.csv", PLACES_HEADER, places_backfill(measures))
    write_csv(out / "brfss_crude.csv", BRFSS_HEADER, brfss(measures, "Crude Prevalence", 10, True))
    write_csv(
        out / "brfss_age_adjusted.csv", BRFSS_HEADER, brfss(measures, "Age-adjusted Prevalence", 0, False)
    )
    (out / "cb_county.geojson").write_text(json.dumps(boundaries(), indent=1) + "\n")
    (out / "popest.csv").write_text(popest())
    nchs = ["fips,code"] + [f"{f},{code}" for f, _n, _l, _p, code, _b in COUNTIES + [TERRITORY]]
    (out / "nchs.csv").write_text("\n".join(nchs) + "\n")
    (out / "county_adjacency.txt").write_text(adjacency())


if __name__ == "__main__":
    main()
