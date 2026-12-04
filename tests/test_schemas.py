"""The schemas are the contract the website is built against, so they must explain themselves."""

import json
from pathlib import Path

import pytest

SCHEMAS = sorted(Path("schemas").glob("*.schema.json"))


def text(name: str) -> str:
    return Path(f"schemas/{name}.schema.json").read_text()


def test_there_are_seven_schemas():
    assert len(SCHEMAS) == 7


@pytest.mark.parametrize("path", SCHEMAS, ids=lambda p: p.name.removesuffix(".schema.json"))
def test_schema_and_its_top_level_properties_are_described(path):
    schema = json.loads(path.read_text())
    assert len(schema.get("description", "")) > 40
    undocumented = [name for name, prop in schema["properties"].items() if not prop.get("description")]
    assert undocumented == []


def test_contract_surprises_are_written_down():
    # a bounding box that wraps the antimeridian, and map coordinates left of zero
    assert "antimeridian" in text("jurisdictions") and "negative" in text("jurisdictions")
    assert "negative" in text("topology")
    # a row with status ok can still lack one adjustment mode
    for name in ("metrics", "processed-counties", "processed-state"):
        assert "withholds" in text(name), name
    # what the status codes and the positional columns mean
    assert all(word in text("metrics") for word in ("not_published", "missing", "yr_offset", "within"))
