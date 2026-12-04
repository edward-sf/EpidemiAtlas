import copy
import dataclasses
import hashlib
import json

import httpx
import pytest

from pipeline.config import load_config
from pipeline.errors import ConfigError, SourceFormatError
from pipeline.fetch import download, fetch_all, socrata_csv

PAGES = {"0": "a,b\n1,2\n3,4\n", "2": "a,b\n5,6\n"}


def is_count(request: httpx.Request) -> bool:
    return request.url.params.get("$select") == "count(*)"


def count_response(n: int) -> httpx.Response:
    return httpx.Response(200, text=f"count\n{n}\n")


def paged_client(fail_at: str | None = None, count: int = 3):
    offsets: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        if is_count(request):
            return count_response(count)
        offset = request.url.params["$offset"]
        offsets.append(offset)
        if offset == fail_at:
            return httpx.Response(500, text="<html>error</html>")
        return httpx.Response(200, text=PAGES.get(offset, "a,b\n"))

    return httpx.Client(transport=httpx.MockTransport(handler)), offsets


def test_socrata_paging_writes_one_header(tmp_path):
    client, offsets = paged_client()
    socrata_csv(client, "https://x", "abcd-1234", tmp_path / "t.csv", page_size=2)
    assert (tmp_path / "t.csv").read_text().splitlines() == ["a,b", "1,2", "3,4", "5,6"]
    assert offsets == ["0", "2"]


def test_socrata_request_shape(tmp_path):
    seen = []

    def handler(request):
        if is_count(request):
            assert request.url.params["$where"] == "year in ('2023')"
            return count_response(0)
        seen.append(request)
        return httpx.Response(200, text="a,b\n")

    client = httpx.Client(transport=httpx.MockTransport(handler))
    socrata_csv(client, "https://x", "abcd-1234", tmp_path / "t.csv", where="year in ('2023')", page_size=2)
    assert seen[0].url.path == "/resource/abcd-1234.csv"
    assert seen[0].url.params["$where"] == "year in ('2023')"
    assert seen[0].url.params["$order"] == ":id"
    assert seen[0].url.params["$limit"] == "2"


def test_quoted_newlines_do_not_break_page_counting(tmp_path):
    pages = {"0": 'a,b\n1,"x\ny"\n3,4\n', "2": "a,b\n5,6\n"}

    def handler(request):
        if is_count(request):
            return count_response(3)
        return httpx.Response(200, text=pages.get(request.url.params["$offset"], "a,b\n"))

    client = httpx.Client(transport=httpx.MockTransport(handler))
    socrata_csv(client, "https://x", "abcd-1234", tmp_path / "t.csv", page_size=2)
    assert (tmp_path / "t.csv").read_text() == 'a,b\n1,"x\ny"\n3,4\n5,6\n'


def test_non_200_raises_and_leaves_no_file(tmp_path):
    client, _ = paged_client(fail_at="2")
    with pytest.raises(httpx.HTTPStatusError):
        socrata_csv(client, "https://x", "abcd-1234", tmp_path / "t.csv", page_size=2)
    assert list(tmp_path.iterdir()) == []


def test_download_is_atomic(tmp_path):
    ok = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(200, content=b"\x00\x01zip")))
    download(ok, "https://x/file.zip", tmp_path / "file.zip")
    assert (tmp_path / "file.zip").read_bytes() == b"\x00\x01zip"

    bad = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(404, text="nope")))
    with pytest.raises(httpx.HTTPStatusError):
        download(bad, "https://x/other.zip", tmp_path / "other.zip")
    assert sorted(p.name for p in tmp_path.iterdir()) == ["file.zip"]


EXPECTED_KEYS = {
    "places_primary",
    "places_backfill",
    "brfss_crude",
    "brfss_age_adjusted",
    "boundaries",
    "popest",
    "adjacency",
    "nchs",
}


def test_fetch_all_skips_existing_and_records_sha(tmp_path):
    cfg = load_config()
    src = cfg.sources
    names = [
        src["places"]["primary"]["filename"],
        src["places"]["backfill"]["filename"],
        src["brfss"]["crude"]["filename"],
        src["brfss"]["age_adjusted"]["filename"],
        src["boundaries"]["filename"],
        src["adjacency"]["filename"],
        src["nchs"]["filename"],
    ]
    for name in names:
        (tmp_path / name).write_text("already here\n")
    requests = []

    def handler(request):
        requests.append(str(request.url))
        return httpx.Response(200, content=b"SUMLEV,STATE\n40,01\n")

    client = httpx.Client(transport=httpx.MockTransport(handler))
    paths = fetch_all(cfg, tmp_path, client=client)

    assert set(paths) == EXPECTED_KEYS
    assert requests == [src["popest"]["url"]]
    manifest = json.loads((tmp_path / "manifest.json").read_text())
    popest_name = src["popest"]["filename"]
    assert manifest[popest_name]["sha256"] == hashlib.sha256(paths["popest"].read_bytes()).hexdigest()
    assert manifest[popest_name]["bytes"] == len(b"SUMLEV,STATE\n40,01\n")
    assert set(manifest) == set(names) | {popest_name}


def test_fetch_all_force_refetches_and_filters_brfss(tmp_path):
    cfg = load_config()
    wheres = {}

    def handler(request):
        if is_count(request):
            return count_response(0)
        if "/resource/" in request.url.path:
            wheres[request.url.path] = request.url.params.get("$where")
            return httpx.Response(200, text="a,b\n")
        return httpx.Response(200, content=b"x")

    client = httpx.Client(transport=httpx.MockTransport(handler))
    (tmp_path / cfg.sources["popest"]["filename"]).write_text("old\n")
    fetch_all(cfg, tmp_path, client=client, force=True)

    assert (tmp_path / cfg.sources["popest"]["filename"]).read_bytes() == b"x"
    crude = f"/resource/{cfg.sources['brfss']['crude']['dataset_id']}.csv"
    primary = f"/resource/{cfg.sources['places']['primary']['dataset_id']}.csv"
    years = ",".join(f"'{y}'" for y in cfg.sources["brfss"]["years"])
    assert wheres[crude] == f"break_out='Overall' AND year in ({years})"
    assert wheres[primary] is None


def test_fetch_all_rejects_unpinned_source(tmp_path):
    cfg = load_config()
    sources = copy.deepcopy(cfg.sources)
    sources["nchs"]["url"] = ""
    broken = dataclasses.replace(cfg, sources=sources)
    client = httpx.Client(transport=httpx.MockTransport(lambda r: count_response(0)))
    with pytest.raises(ConfigError, match="nchs"):
        fetch_all(broken, tmp_path, client=client)


def test_short_table_fails_and_leaves_no_file(tmp_path):
    # the server says the table has 5 rows but the pages only deliver 3: a truncated download
    client, _ = paged_client(count=5)
    with pytest.raises(SourceFormatError) as excinfo:
        socrata_csv(client, "https://x", "abcd-1234", tmp_path / "t.csv", page_size=2)
    assert "abcd-1234" in str(excinfo.value) and "5" in str(excinfo.value) and "3" in str(excinfo.value)
    assert list(tmp_path.iterdir()) == []


def test_changed_release_is_downloaded_again_without_force(tmp_path):
    # the file name stays "places_primary.csv" across releases, so an existing file proves nothing
    cfg = load_config()
    requested = []

    def handler(request):
        if is_count(request):
            return count_response(0)
        requested.append(request.url.path)
        return (
            httpx.Response(200, text="a,b\n")
            if "/resource/" in request.url.path
            else httpx.Response(200, content=b"x")
        )

    client = httpx.Client(transport=httpx.MockTransport(handler))
    fetch_all(cfg, tmp_path, client=client)
    requested.clear()
    fetch_all(cfg, tmp_path, client=client)
    assert requested == []  # nothing changed, nothing fetched

    sources = copy.deepcopy(cfg.sources)
    sources["places"]["primary"]["dataset_id"] = "next-rel1"
    sources["brfss"]["years"] = [2022, 2023, 2024]
    fetch_all(dataclasses.replace(cfg, sources=sources), tmp_path, client=client)
    crude = cfg.sources["brfss"]["crude"]["dataset_id"]
    adjusted = cfg.sources["brfss"]["age_adjusted"]["dataset_id"]
    assert sorted(requested) == sorted(
        ["/resource/next-rel1.csv", f"/resource/{crude}.csv", f"/resource/{adjusted}.csv"]
    )
