"""Names shared by every stage: table columns, status codes, adjustment modes."""

ADJ = ("aa", "cr")

STATUS_CODE = {"ok": 0, "missing": 1, "not_published": 2}

SPINE_COLUMNS = [
    "idx",
    "fips",
    "level",
    "name",
    "namelsad",
    "state_fips",
    "state_abbr",
    "state_name",
    "slug",
    "state_slug",
    "pop",
    "land_area_sqmi",
    "nchs",
    "census_region",
    "census_division",
]

OBS_COLUMNS = [
    "fips",
    "measure_id",
    "adj",
    "value",
    "lo",
    "hi",
    "data_year",
    "backfilled",
    "status",
]
