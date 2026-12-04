"""Load sources.yaml and wave1_measures.yaml into one validated Config."""

import hashlib
from dataclasses import dataclass
from pathlib import Path

import yaml

from pipeline.errors import ConfigError

CONFIG_DIR = Path(__file__).parent / "config"
DEFAULT_SOURCES = CONFIG_DIR / "sources.yaml"
DEFAULT_MEASURES = CONFIG_DIR / "wave1_measures.yaml"

POLARITIES = ("adverse", "protective")


@dataclass(frozen=True)
class BrfssMapping:
    question_ids: tuple[str, ...]
    response_id: str


@dataclass(frozen=True)
class Measure:
    id: str
    places_measure_id: str
    name: str
    short_name: str
    domain: str
    unit: str
    polarity: str
    default_flagship: bool
    description: str
    methodology_note: str
    synonyms: tuple[str, ...]
    brfss: BrfssMapping | None
    not_published_reason: str | None


@dataclass(frozen=True)
class Domain:
    id: str
    name: str


@dataclass(frozen=True)
class Config:
    sources: dict
    domains: tuple[Domain, ...]
    measures: tuple[Measure, ...]
    config_hash: str


def _parse_brfss(measure_id: str, raw: dict) -> tuple[BrfssMapping | None, str | None]:
    reason = raw.get("not_published")
    has_mapping = "question_ids" in raw or "response_id" in raw
    if reason and has_mapping:
        raise ConfigError(f"measure {measure_id}: has both a BRFSS mapping and a not_published reason")
    if reason:
        return None, str(reason)
    if not raw.get("question_ids") or not raw.get("response_id"):
        raise ConfigError(f"measure {measure_id}: needs question_ids and response_id, or not_published")
    return BrfssMapping(tuple(raw["question_ids"]), str(raw["response_id"])), None


def _parse_measure(raw: dict, domain_ids: set[str]) -> Measure:
    measure_id = raw.get("id")
    if not measure_id:
        raise ConfigError(f"measure without an id: {raw!r}")
    try:
        if raw["polarity"] not in POLARITIES:
            raise ConfigError(f"measure {measure_id}: polarity must be one of {POLARITIES}")
        if raw["domain"] not in domain_ids:
            raise ConfigError(f"measure {measure_id}: unknown domain {raw['domain']!r}")
        brfss, reason = _parse_brfss(measure_id, raw["brfss"])
        return Measure(
            id=measure_id,
            places_measure_id=raw["places_measure_id"],
            name=raw["name"],
            short_name=raw["short_name"],
            domain=raw["domain"],
            unit=raw["unit"],
            polarity=raw["polarity"],
            default_flagship=bool(raw.get("default_flagship", False)),
            description=raw["description"],
            methodology_note=raw["methodology_note"],
            synonyms=tuple(raw.get("synonyms", ())),
            brfss=brfss,
            not_published_reason=reason,
        )
    except KeyError as missing:
        raise ConfigError(f"measure {measure_id}: missing field {missing}") from None


def _reject_duplicates(measures: list[Measure]) -> None:
    for field in ("id", "places_measure_id"):
        seen: set[str] = set()
        for measure in measures:
            value = getattr(measure, field)
            if value in seen:
                raise ConfigError(f"measure {measure.id}: duplicate {field} {value!r}")
            seen.add(value)


def load_config(sources_path: Path = DEFAULT_SOURCES, measures_path: Path = DEFAULT_MEASURES) -> Config:
    sources_bytes = Path(sources_path).read_bytes()
    measures_bytes = Path(measures_path).read_bytes()
    sources = yaml.safe_load(sources_bytes)
    catalog = yaml.safe_load(measures_bytes)

    domains = tuple(Domain(d["id"], d["name"]) for d in catalog["domains"])
    domain_ids = {d.id for d in domains}
    measures = [_parse_measure(raw, domain_ids) for raw in catalog["measures"]]
    _reject_duplicates(measures)

    digest = hashlib.sha256(sources_bytes + b"\x00" + measures_bytes).hexdigest()
    return Config(sources=sources, domains=domains, measures=tuple(measures), config_hash=digest)
