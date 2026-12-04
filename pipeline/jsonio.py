"""The single JSON writer, the build ID, and schema validation."""

import functools
import hashlib
import json
from importlib import metadata
from pathlib import Path

import jsonschema

from pipeline.config import Config

SCHEMA_DIR = Path("schemas")


def write_json(path: Path, obj) -> None:
    """Write deterministic JSON: UTF-8, compact, insertion order kept, one trailing newline."""
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(obj, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    path.write_bytes(text.encode("utf-8") + b"\n")


def source_filenames(cfg: Config) -> list[str]:
    """The raw files a build reads, in a fixed order."""
    src = cfg.sources
    return [
        src["places"]["primary"]["filename"],
        src["places"]["backfill"]["filename"],
        src["brfss"]["crude"]["filename"],
        src["brfss"]["age_adjusted"]["filename"],
        src["boundaries"]["filename"],
        src["popest"]["filename"],
        src["adjacency"]["filename"],
        src["nchs"]["filename"],
    ]


def make_build_id(cfg: Config, raw_dir: Path) -> str:
    """Release labels plus a short hash of the configuration, the pipeline version and the raw files.

    CDC sometimes revises a release in place under the same label, so the downloaded bytes are
    part of the identity: different figures never share a build ID.
    """
    digest = hashlib.sha256(f"{cfg.config_hash}:{metadata.version('epidemiatlas-pipeline')}".encode())
    for filename in source_filenames(cfg):
        digest.update(hashlib.sha256((Path(raw_dir) / filename).read_bytes()).digest())
    places = cfg.sources["places"]
    return f"{places['primary']['label']}+{places['backfill']['label']}-{digest.hexdigest()[:8]}"


@functools.cache
def _validator(schema_name: str) -> jsonschema.Draft202012Validator:
    schema = json.loads((SCHEMA_DIR / f"{schema_name}.schema.json").read_text())
    jsonschema.Draft202012Validator.check_schema(schema)
    return jsonschema.Draft202012Validator(schema)


def validate(path: Path, schema_name: str) -> None:
    """Check a JSON file against schemas/<schema_name>.schema.json; raises jsonschema.ValidationError."""
    _validator(schema_name).validate(json.loads(Path(path).read_text()))
