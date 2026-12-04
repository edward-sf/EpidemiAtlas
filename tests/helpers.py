"""Small helpers shared by the test modules."""

import json
import shutil
from pathlib import Path

import polars as pl


def cell(obs: pl.DataFrame, fips: str, measure_id: str, adj: str) -> dict:
    """The one observation row for a jurisdiction, measure and adjustment mode."""
    return obs.row(
        by_predicate=(pl.col("fips") == fips) & (pl.col("measure_id") == measure_id) & (pl.col("adj") == adj),
        named=True,
    )


def copy_raw(mini_raw: Path, tmp_path: Path) -> Path:
    dest = tmp_path / "raw"
    shutil.copytree(mini_raw, dest)
    return dest


def edit_lines(path: Path, change) -> None:
    """Rewrite a text file line by line; `change(line)` returns a line, a list of lines, or None to drop."""
    out: list[str] = []
    for line in path.read_text().splitlines():
        result = change(line)
        if result is None:
            continue
        out.extend(result if isinstance(result, list) else [result])
    path.write_text("\n".join(out) + "\n")


def load(path: Path):
    return json.loads(Path(path).read_text())
