from collections import Counter
from pathlib import Path

import pytest
import yaml

from pipeline.config import DEFAULT_MEASURES, DEFAULT_SOURCES, load_config
from pipeline.errors import ConfigError


def test_measure_catalog_shape():
    cfg = load_config()
    assert len(cfg.measures) == 32
    assert [d.id for d in cfg.domains] == [
        "chronic_conditions",
        "health_behaviors",
        "preventive_care",
        "health_status",
        "disability",
    ]
    assert Counter(m.domain for m in cfg.measures) == {
        "chronic_conditions": 12,
        "health_behaviors": 4,
        "preventive_care": 6,
        "health_status": 3,
        "disability": 7,
    }
    assert cfg.measures[0].id == "diabetes"
    assert cfg.measures[0].places_measure_id == "DIABETES"
    assert len({m.id for m in cfg.measures}) == 32
    assert len({m.places_measure_id for m in cfg.measures}) == 32


def test_polarity_flagship_and_mapping():
    cfg = load_config()
    by_id = {m.id: m for m in cfg.measures}
    assert {m.id for m in cfg.measures if m.polarity == "protective"} == {
        "routine-checkup",
        "dental-visit",
        "cholesterol-screening",
        "colorectal-screening",
        "mammography",
        "bp-medication",
    }
    assert {m.id for m in cfg.measures if m.default_flagship} == {
        "diabetes",
        "obesity",
        "smoking",
        "routine-checkup",
    }
    assert {m.id for m in cfg.measures if m.brfss is None} == {
        "short-sleep",
        "bp-medication",
        "any-disability",
    }
    assert all(m.not_published_reason for m in cfg.measures if m.brfss is None)
    assert all(m.not_published_reason is None for m in cfg.measures if m.brfss is not None)
    assert by_id["cancer"].brfss.question_ids == ("CHCOCNC1", "CHCOCNCR")
    assert by_id["physical-inactivity"].brfss.response_id == "RESP054"
    assert "hypertension" in by_id["high-blood-pressure"].synonyms


def test_every_measure_has_plain_language_copy():
    cfg = load_config()
    for m in cfg.measures:
        assert m.unit == "%"
        assert m.name and m.short_name and m.description and m.methodology_note, m.id


def test_sources_are_exposed_unchanged():
    cfg = load_config()
    assert cfg.sources["places"]["primary"]["dataset_id"] == "swc5-untb"
    assert cfg.sources["places"]["us_location_id"] == "59"
    assert cfg.sources["brfss"]["years"] == [2020, 2021, 2022, 2023]
    assert cfg.sources["synthetic"] is False


def test_config_hash_changes_with_content(tmp_path):
    cfg = load_config()
    alt = tmp_path / "sources.yaml"
    alt.write_text(DEFAULT_SOURCES.read_text() + "\n# x\n")
    assert len(cfg.config_hash) == 64
    assert load_config(sources_path=alt).config_hash != cfg.config_hash


def _mutated_measures(tmp_path: Path, mutate) -> Path:
    doc = yaml.safe_load(DEFAULT_MEASURES.read_text())
    mutate(doc)
    path = tmp_path / "measures.yaml"
    path.write_text(yaml.safe_dump(doc, sort_keys=False, allow_unicode=True))
    return path


def _bad_polarity(doc):
    doc["measures"][0]["polarity"] = "good"


def _mapping_and_reason(doc):
    doc["measures"][0]["brfss"]["not_published"] = "both given"


def _unknown_domain(doc):
    doc["measures"][0]["domain"] = "weather"


def _duplicate_id(doc):
    doc["measures"][1]["id"] = "diabetes"


@pytest.mark.parametrize("mutate", [_bad_polarity, _mapping_and_reason, _unknown_domain, _duplicate_id])
def test_invalid_measure_rejected(tmp_path, mutate):
    path = _mutated_measures(tmp_path, mutate)
    with pytest.raises(ConfigError, match="diabetes"):
        load_config(measures_path=path)
