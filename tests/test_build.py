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
    repo = Path.cwd()  # run from another folder: the tool must find its own config and schemas
    result = subprocess.run(
        ["uv", "run", "--project", str(repo), "pipeline", "build",
         "--sources", str(repo / "tests/raw_mini/sources.yaml"),
         "--raw", str(repo / "tests/raw_mini"), "--out", str(tmp_path)],
        capture_output=True, text=True, cwd=tmp_path,
    )  # fmt: skip
    assert result.returncode == 0, result.stderr
    assert "fixture-a+fixture-b-" in result.stdout and "44 files" in result.stdout
    assert (tmp_path / "public/data/catalog.json").exists()


def test_failed_build_keeps_previous_output(mini_raw, mini_cfg, tmp_path):
    from helpers import copy_raw, edit_lines

    from pipeline.errors import DataIntegrityError

    out = tmp_path / "out"
    run_build(mini_raw, out, mini_cfg)
    before = tree(out)
    raw = copy_raw(mini_raw, tmp_path)  # a duplicated PLACES line makes the next build fail
    edit_lines(
        raw / "places_primary.csv",
        lambda ln: [ln, ln] if ",51059," in ln and ",DIABETES," in ln and "Age-adjusted" in ln else ln,
    )
    with pytest.raises(DataIntegrityError):
        run_build(raw, out, mini_cfg)
    assert tree(out) == before
    assert not (out / ".pipeline-staging").exists()


def test_build_that_fails_while_writing_keeps_previous_output(mini_raw, mini_cfg, tmp_path, monkeypatch):
    # fail as late as possible: after every file is written, when they are checked against the schemas
    import jsonschema
    from helpers import copy_raw, edit_lines

    import pipeline.build as build_module

    out = tmp_path / "out"
    run_build(mini_raw, out, mini_cfg)
    before = tree(out)
    raw = copy_raw(mini_raw, tmp_path)  # different inputs, so a replaced output would be visibly different
    edit_lines(raw / "popest.csv", lambda ln: ln.replace(",25144", ",25145"))

    def reject(path, schema_name):
        raise jsonschema.ValidationError(f"{path} rejected for the test")

    monkeypatch.setattr(build_module, "validate", reject)
    with pytest.raises(jsonschema.ValidationError):
        run_build(raw, out, mini_cfg)
    assert tree(out) == before
    assert not (out / ".pipeline-staging").exists()


def test_successful_build_leaves_no_staging_folder(mini_raw, mini_cfg, tmp_path):
    run_build(mini_raw, tmp_path, mini_cfg)
    assert not (tmp_path / ".pipeline-staging").exists()
    assert (tmp_path / "public/data/catalog.json").exists() and (
        tmp_path / "data/processed/states/51.json"
    ).exists()


def test_leftover_staging_folder_is_cleared(mini_raw, mini_cfg, tmp_path):
    junk = tmp_path / ".pipeline-staging" / "public" / "data" / "junk.json"
    junk.parent.mkdir(parents=True)
    junk.write_text("{}")
    run_build(mini_raw, tmp_path, mini_cfg)
    assert not (tmp_path / "public" / "data" / "junk.json").exists()
    assert not (tmp_path / ".pipeline-staging").exists()
