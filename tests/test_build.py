import dataclasses
import json
import subprocess
from pathlib import Path

import pytest

from pipeline.build import run_build
from pipeline.errors import ConfigError

FIXTURE = Path("fixtures/mini")


def tree(root: Path) -> dict[str, bytes]:
    return {
        p.relative_to(root).as_posix(): p.read_bytes()
        for p in sorted(root.rglob("*"))
        if p.is_file() and p.name != "README.md"
    }


def test_two_builds_are_byte_identical(mini_raw, mini_cfg, tmp_path):
    run_build(mini_raw, tmp_path / "a", mini_cfg)
    run_build(mini_raw, tmp_path / "b", mini_cfg)
    first, second = tree(tmp_path / "a"), tree(tmp_path / "b")
    assert len(first) == 4 + 32 + 4 + 4
    assert first == second


def test_build_returns_the_build_id_in_every_file(mini_raw, mini_cfg, tmp_path):
    build_id = run_build(mini_raw, tmp_path, mini_cfg)
    assert json.loads((tmp_path / "public/data/catalog.json").read_text())["build_id"] == build_id
    assert json.loads((tmp_path / "data/processed/states/51.json").read_text())["build_id"] == build_id


def test_committed_fixture_is_current(mini_raw, mini_cfg, tmp_path):
    run_build(mini_raw, tmp_path, mini_cfg)
    built, committed = tree(tmp_path), tree(FIXTURE)
    assert sorted(built) == sorted(committed)
    stale = [name for name in built if built[name] != committed[name]]
    assert not stale, f"fixtures/mini is out of date; rebuild it (see fixtures/mini/README.md): {stale[:5]}"


def test_fixture_readme_says_how_to_rebuild():
    text = (FIXTURE / "README.md").read_text()
    assert "synthetic" in text.lower()
    assert (
        "uv run pipeline build --sources tests/raw_mini/sources.yaml --raw tests/raw_mini --out fixtures/mini"
        in text
    )


def test_build_removes_stale_output(mini_raw, mini_cfg, tmp_path):
    stale_metric = tmp_path / "public" / "data" / "metrics" / "retired-measure.json"
    stale_state = tmp_path / "data" / "processed" / "states" / "99.json"
    for stale in (stale_metric, stale_state):
        stale.parent.mkdir(parents=True)
        stale.write_text("{}")
    keep = [tmp_path / "public" / "other.txt", tmp_path / "data" / "raw" / "kept.csv", tmp_path / "README.md"]
    for path in keep:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("x")
    run_build(mini_raw, tmp_path, mini_cfg)
    assert not stale_metric.exists() and not stale_state.exists()
    assert all(path.exists() for path in keep)


def test_real_build_requires_us_row_derivation(mini_raw, mini_cfg, tmp_path):
    sources = json.loads(json.dumps(mini_cfg.sources))
    sources["synthetic"] = False
    sources["places"]["us_row_derivation"] = "  "
    with pytest.raises(ConfigError, match="us_row_derivation"):
        run_build(mini_raw, tmp_path, dataclasses.replace(mini_cfg, sources=sources))
    assert not (tmp_path / "public").exists()


def test_cli_build(tmp_path):
    result = subprocess.run(
        ["uv", "run", "pipeline", "build", "--sources", "tests/raw_mini/sources.yaml",
         "--raw", "tests/raw_mini", "--out", str(tmp_path)],
        capture_output=True, text=True,
    )  # fmt: skip
    assert result.returncode == 0, result.stderr
    assert "fixture-a+fixture-b-" in result.stdout and "44 files" in result.stdout
    assert (tmp_path / "public/data/catalog.json").exists()
