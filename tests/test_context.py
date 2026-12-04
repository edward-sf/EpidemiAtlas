import polars as pl
import pytest
from helpers import copy_raw

from pipeline.context import compute_peers, load_neighbors
from pipeline.errors import SourceFormatError
from pipeline.spine import build_spine


def test_neighbors(mini_raw, mini_cfg):
    n = load_neighbors(mini_raw, mini_cfg, build_spine(mini_raw, mini_cfg))
    assert n["11001"] == ["51013"]  # 24031 is outside the spine; the self row is dropped
    assert n["51059"] == ["51013", "51600"]
    assert n["51013"] == ["11001", "51059"]
    assert set(n) == {"09110", "09170", "11001", "21067", "21111", "51013", "51059", "51600"}


def test_county_with_no_listed_neighbors_gets_an_empty_list(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    path = raw / "county_adjacency.txt"
    path.write_text("\n".join(ln for ln in path.read_text().splitlines() if "21067" not in ln) + "\n")
    n = load_neighbors(raw, mini_cfg, build_spine(raw, mini_cfg))
    assert n["21067"] == [] and n["21111"] == []


def test_adjacency_header_is_checked(mini_raw, mini_cfg, tmp_path):
    raw = copy_raw(mini_raw, tmp_path)
    path = raw / "county_adjacency.txt"
    path.write_text(path.read_text().replace("Neighbor GEOID", "Neighbor Code"))
    with pytest.raises(SourceFormatError, match="county_adjacency.txt"):
        load_neighbors(raw, mini_cfg, build_spine(raw, mini_cfg))


def test_peers(mini_raw, mini_cfg):
    p = compute_peers(build_spine(mini_raw, mini_cfg))
    assert p["51059"] == [
        ("51600", "state")
    ]  # one in-state peer; no same-tier county elsewhere in division 5
    assert p["51013"] == [("11001", "division")]  # no in-state tier-1 peer
    assert p["11001"] == [("21111", "nation"), ("51013", "nation")]  # single-county state; closest first
    assert p["09170"] == []  # tier 3 in division 1: nobody
    assert set(p) == {"09110", "09170", "11001", "21067", "21111", "51013", "51059", "51600"}


def county(fips: str, pop: int, nchs: int, division: int) -> dict:
    return {
        "fips": fips,
        "level": "county",
        "state_fips": fips[:2],
        "pop": pop,
        "nchs": nchs,
        "census_division": division,
    }


def test_peer_cap_order_and_fill():
    rows = [
        county(f"01{n:03d}", 1000 * n, 4, 6) for n in range(1, 10)
    ]  # nine same-tier counties in one state
    rows += [county("02001", 5000, 4, 6), county("02002", 5100, 4, 6)]  # a two-county state, same division
    # same tier but another division: never a peer here. Its state has a second county (another
    # tier), so the single-county "nation" rule does not apply to it.
    rows += [county("03001", 5050, 4, 9), county("03002", 900, 1, 9)]
    rows += [county("01500", 5000, 2, 6)]  # other tier: never a peer
    peers = compute_peers(pl.DataFrame(rows))

    # eight in-state candidates -> the six closest in population, ties broken by FIPS
    assert peers["01005"] == [
        ("01004", "state"), ("01006", "state"), ("01003", "state"),
        ("01007", "state"), ("01002", "state"), ("01008", "state"),
    ]  # fmt: skip
    # one in-state peer (< 3) -> filled to six from the division, closest first
    assert peers["02001"] == [
        ("02002", "state"),
        ("01005", "division"), ("01004", "division"), ("01006", "division"),
        ("01003", "division"), ("01007", "division"),
    ]  # fmt: skip
    assert peers["03001"] == [] and peers["01500"] == []


def test_three_in_state_peers_are_not_topped_up():
    rows = [county(f"01{n:03d}", 1000 * n, 4, 6) for n in range(1, 5)]  # four counties: three peers each
    rows += [county(f"02{n:03d}", 1000 * n, 4, 6) for n in range(1, 5)]
    peers = compute_peers(pl.DataFrame(rows))
    assert peers["01001"] == [("01002", "state"), ("01003", "state"), ("01004", "state")]
