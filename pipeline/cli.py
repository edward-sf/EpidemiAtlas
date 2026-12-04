"""Command line entry point: `uv run pipeline <command>`."""

import argparse
import sys


def _not_implemented(args: argparse.Namespace) -> int:
    print(f"{args.command}: not implemented")
    return 1


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="pipeline", description="EpidemiAtlas data and geometry pipeline")
    commands = parser.add_subparsers(dest="command", required=True)
    for name, summary in [
        ("verify-sources", "check the measure mapping against live CDC data"),
        ("fetch", "download every pinned source into the raw folder"),
        ("build", "build all data artifacts from the raw folder"),
    ]:
        commands.add_parser(name, help=summary).set_defaults(run=_not_implemented)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    return args.run(args)


if __name__ == "__main__":
    sys.exit(main())
