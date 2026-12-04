from pathlib import Path

import pytest

from pipeline.config import load_config

RAW_MINI = Path("tests/raw_mini")


@pytest.fixture(scope="session")
def mini_raw() -> Path:
    return RAW_MINI


@pytest.fixture(scope="session")
def mini_cfg():
    return load_config(sources_path=RAW_MINI / "sources.yaml")
