"""Download every pinned source into the raw folder, reproducibly.

Files are written under a temporary name and renamed only when complete, so a
failed or interrupted download never leaves something that looks finished.
"""

import csv
import hashlib
import io
import json
from collections.abc import Callable
from pathlib import Path
from typing import BinaryIO

import httpx

from pipeline.config import Config
from pipeline.errors import ConfigError, SourceFormatError

MANIFEST = "manifest.json"


def _write_atomically(dest: Path, write: Callable[[BinaryIO], None]) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    part = dest.with_suffix(dest.suffix + ".part")
    try:
        with part.open("wb") as handle:
            write(handle)
        part.replace(dest)
    finally:
        part.unlink(missing_ok=True)


def _count_records(text: str) -> int:
    """Data records in a CSV page; quoted fields may contain newlines."""
    return max(sum(1 for _ in csv.reader(io.StringIO(text))) - 1, 0)


def socrata_csv(
    client: httpx.Client,
    base: str,
    dataset_id: str,
    dest: Path,
    where: str | None = None,
    page_size: int = 50000,
) -> None:
    """Fetch a whole Socrata table as CSV, page by page, with one header line."""
    url = f"{base}/resource/{dataset_id}.csv"
    count_params = {"$select": "count(*)", **({"$where": where} if where else {})}
    count_response = client.get(url, params=count_params)
    count_response.raise_for_status()
    expected = int(count_response.text.split()[1].strip('"'))

    def write(handle: BinaryIO) -> None:
        offset = 0
        while True:
            params = {"$limit": page_size, "$offset": offset, "$order": ":id"}
            if where:
                params["$where"] = where
            response = client.get(url, params=params)
            response.raise_for_status()
            text = response.text
            if text and not text.endswith("\n"):
                text += "\n"
            body = text if offset == 0 else text.split("\n", 1)[1] if "\n" in text else ""
            handle.write(body.encode("utf-8"))
            records = _count_records(text)
            offset += records
            if records < page_size:
                break
        if offset != expected:  # a short page in the middle would otherwise look like the end
            raise SourceFormatError(
                f"{dataset_id}: the server reports {expected} rows but {offset} were downloaded; try again"
            )

    _write_atomically(dest, write)


def download(client: httpx.Client, url: str, dest: Path) -> None:
    """Fetch one file as-is."""

    def write(handle: BinaryIO) -> None:
        with client.stream("GET", url, follow_redirects=True) as response:
            response.raise_for_status()
            for chunk in response.iter_bytes():
                handle.write(chunk)

    _write_atomically(dest, write)


def _plan(cfg: Config) -> dict[str, dict]:
    """What to fetch for each key: a filename plus either a Socrata table or a URL."""
    src = cfg.sources
    years = ",".join(f"'{year}'" for year in src["brfss"]["years"])
    brfss_where = f"break_out='Overall' AND year in ({years})"
    plan = {
        "places_primary": {**src["places"]["primary"], "where": None},
        "places_backfill": {**src["places"]["backfill"], "where": None},
        "brfss_crude": {**src["brfss"]["crude"], "where": brfss_where},
        "brfss_age_adjusted": {**src["brfss"]["age_adjusted"], "where": brfss_where},
        "boundaries": src["boundaries"],
        "popest": src["popest"],
        "adjacency": src["adjacency"],
        "nchs": src["nchs"],
    }
    for key, item in plan.items():
        if not item.get("filename") or not (item.get("dataset_id") or item.get("url")):
            raise ConfigError(f"source {key!r} is not pinned: it needs a filename and a url or dataset_id")
    return plan


def fetch_all(
    cfg: Config, raw_dir: Path, client: httpx.Client | None = None, force: bool = False
) -> dict[str, Path]:
    """Download every source that is not already in raw_dir; return key -> path."""
    plan = _plan(cfg)
    base = cfg.sources["socrata_base"]
    owns_client = client is None
    client = client or httpx.Client(timeout=300.0)
    paths: dict[str, Path] = {}
    manifest: dict[str, dict] = {}
    manifest_path = Path(raw_dir) / MANIFEST
    previous = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}
    try:
        for key, item in plan.items():
            dest = Path(raw_dir) / item["filename"]
            if item.get("dataset_id"):
                url, where = f"{base}/resource/{item['dataset_id']}.csv", item["where"]
            else:
                url, where = item["url"], None
            # File names do not change between releases, so a file recorded for another request is stale.
            recorded = previous.get(item["filename"])
            stale = recorded is not None and (recorded.get("url"), recorded.get("where")) != (url, where)
            if force or stale or not dest.exists():
                if item.get("dataset_id"):
                    socrata_csv(client, base, item["dataset_id"], dest, where=where)
                else:
                    download(client, url, dest)
            paths[key] = dest
            data = dest.read_bytes()
            manifest[item["filename"]] = {
                "url": url,
                "where": where,
                "sha256": hashlib.sha256(data).hexdigest(),
                "bytes": len(data),
            }
    finally:
        if owns_client:
            client.close()
    manifest_path.write_text(json.dumps(manifest, indent=2, sort_keys=True) + "\n")
    return paths
