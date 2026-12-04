import re

import pytest

from pipeline.jsonio import make_build_id, write_json


def test_write_json_is_canonical(tmp_path):
    write_json(tmp_path / "a" / "b.json", {"é": 1.0, "n": None, "list": [1, 2.5, "x"]})
    assert (tmp_path / "a" / "b.json").read_bytes() == '{"é":1.0,"n":null,"list":[1,2.5,"x"]}\n'.encode()


def test_write_json_refuses_nan(tmp_path):
    with pytest.raises(ValueError):
        write_json(tmp_path / "b.json", {"v": float("nan")})


def test_build_id(mini_cfg, mini_raw):
    build_id = make_build_id(mini_cfg, mini_raw)
    assert re.fullmatch(r"fixture-a\+fixture-b-[0-9a-f]{8}", build_id)
    assert make_build_id(mini_cfg, mini_raw) == build_id


def test_build_id_changes_when_a_downloaded_file_changes(mini_cfg, mini_raw, tmp_path):
    # CDC revises a release in place under the same label; a citation's build ID must tell the two apart
    import shutil

    raw = tmp_path / "raw"
    shutil.copytree(mini_raw, raw)
    before = make_build_id(mini_cfg, raw)
    with (raw / "places_primary.csv").open("a") as handle:
        handle.write("\n")
    assert make_build_id(mini_cfg, raw) != before
    assert make_build_id(mini_cfg, mini_raw) == before


def test_build_id_changes_when_the_pipeline_code_changes(mini_cfg, mini_raw, tmp_path, monkeypatch):
    import dataclasses

    import pipeline.jsonio as jsonio

    real_cfg = dataclasses.replace(mini_cfg, sources={**mini_cfg.sources, "synthetic": False})
    code = tmp_path / "pkg"
    code.mkdir()
    (code / "a.py").write_text("x = 1\n")
    monkeypatch.setattr(jsonio, "PACKAGE_DIR", code)
    before = make_build_id(real_cfg, mini_raw)
    fixture_before = make_build_id(mini_cfg, mini_raw)
    (code / "a.py").write_text("x = 2\n")
    assert make_build_id(real_cfg, mini_raw) != before
    # the committed fixture is versioned by git, so its ID follows its inputs only
    assert make_build_id(mini_cfg, mini_raw) == fixture_before
