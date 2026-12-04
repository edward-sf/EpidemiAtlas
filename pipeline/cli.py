"""Command line entry point: `uv run pipeline <command>`."""

import argparse
import datetime
import json
import sys
from pathlib import Path

from pipeline.config import DEFAULT_MEASURES, DEFAULT_SOURCES, load_config

VERIFICATION_REPORT = Path("pipeline/config/source_verification.json")


def _not_implemented(args: argparse.Namespace) -> int:
    print(f"{args.command}: not implemented")
    return 1


def _verify_sources(args: argparse.Namespace) -> int:
    from pipeline import verify

    cfg = load_config(args.sources, args.measures)
    report = verify.run(cfg, checked_on=datetime.date.today().isoformat())
    for measure_id, result in report["measures"].items():
        detail = (
            f"cr={result.get('n_states_cr')} aa={result.get('n_states_aa')} "
            f"median_abs_diff={result.get('median_abs_diff')}"
            if result["verdict"] != "not_published"
            else result["reason"]
        )
        print(f"{result['verdict']:<14} {measure_id:<32} {result['headline_year']}  {detail}")
    VERIFICATION_REPORT.write_text(json.dumps(report, indent=2, sort_keys=True) + "\n")
    print(f"not_published: {report['not_published_count']}  failed: {len(report['failed'])}")
    return 1 if report["failed"] else 0


def _fetch(args: argparse.Namespace) -> int:
    from pipeline import fetch

    cfg = load_config(args.sources, args.measures)
    paths = fetch.fetch_all(cfg, args.raw, force=args.force)
    for key, path in paths.items():
        print(f"{key:<20} {path}  {path.stat().st_size:,} bytes")
    return 0


def _add_config_arguments(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--sources", type=Path, default=DEFAULT_SOURCES)
    parser.add_argument("--measures", type=Path, default=DEFAULT_MEASURES)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="pipeline", description="EpidemiAtlas data and geometry pipeline")
    commands = parser.add_subparsers(dest="command", required=True)
    verify_parser = commands.add_parser(
        "verify-sources", help="check the measure mapping against live CDC data"
    )
    _add_config_arguments(verify_parser)
    verify_parser.set_defaults(run=_verify_sources)
    fetch_parser = commands.add_parser("fetch", help="download every pinned source into the raw folder")
    _add_config_arguments(fetch_parser)
    fetch_parser.add_argument("--raw", type=Path, default=Path("data/raw"))
    fetch_parser.add_argument("--force", action="store_true", help="download again even if a file exists")
    fetch_parser.set_defaults(run=_fetch)
    for name, summary in [
        ("build", "build all data artifacts from the raw folder"),
    ]:
        commands.add_parser(name, help=summary).set_defaults(run=_not_implemented)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return args.run(args)


if __name__ == "__main__":
    sys.exit(main())
