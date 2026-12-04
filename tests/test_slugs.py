import pytest

from pipeline.slugs import slugify


@pytest.mark.parametrize(
    "text,slug",
    [
        ("Fairfax city", "fairfax-city"),
        ("St. Louis County", "st-louis-county"),
        ("Doña Ana County", "dona-ana-county"),
        ("Prince George's County", "prince-georges-county"),
        ("District of Columbia", "district-of-columbia"),
        ("Anchorage Municipality", "anchorage-municipality"),
        ("Matanuska-Susitna Borough", "matanuska-susitna-borough"),
        ("  Lac qui Parle County ", "lac-qui-parle-county"),
    ],
)
def test_slugify(text, slug):
    assert slugify(text) == slug
