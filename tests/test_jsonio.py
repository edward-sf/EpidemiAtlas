import re

import pytest

from pipeline.jsonio import make_build_id, write_json


def test_write_json_is_canonical(tmp_path):
    write_json(tmp_path / "a" / "b.json", {"é": 1.0, "n": None, "list": [1, 2.5, "x"]})
    assert (tmp_path / "a" / "b.json").read_bytes() == '{"é":1.0,"n":null,"list":[1,2.5,"x"]}\n'.encode()


def test_write_json_refuses_nan(tmp_path):
    with pytest.raises(ValueError):
        write_json(tmp_path / "b.json", {"v": float("nan")})


def test_build_id(mini_cfg):
    build_id = make_build_id(mini_cfg)
    assert re.fullmatch(r"fixture-a\+fixture-b-[0-9a-f]{8}", build_id)
    assert make_build_id(mini_cfg) == build_id
