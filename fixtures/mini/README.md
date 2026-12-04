# Synthetic fixture

Everything under this folder is **synthetic**: four states and eight counties with made-up numbers, in exactly the shapes the real pipeline writes to `data/processed/` and `public/data/`. It exists so the site can be built and tested without running the full pipeline. None of it is real health data.

It is generated, not written. Do not edit it by hand; rebuild it with:

```bash
uv run pipeline build --sources tests/raw_mini/sources.yaml --raw tests/raw_mini --out fixtures/mini
```

A test (`tests/test_build.py`) fails if this folder is out of date.
