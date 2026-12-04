"""The single JSON writer, the build ID, and schema validation."""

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


def make_build_id(cfg: Config) -> str:
    """Release labels plus a short hash of the configuration and the pipeline version."""
    version = metadata.version("epidemiatlas-pipeline")
    digest = hashlib.sha256(f"{cfg.config_hash}:{version}".encode()).hexdigest()[:8]
    places = cfg.sources["places"]
    return f"{places['primary']['label']}+{places['backfill']['label']}-{digest}"


def validate(path: Path, schema_name: str) -> None:
    """Check a JSON file against schemas/<schema_name>.schema.json; raises jsonschema.ValidationError."""
    schema = json.loads((SCHEMA_DIR / f"{schema_name}.schema.json").read_text())
    jsonschema.Draft202012Validator.check_schema(schema)
    jsonschema.Draft202012Validator(schema).validate(json.loads(Path(path).read_text()))
