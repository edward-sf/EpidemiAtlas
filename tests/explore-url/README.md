# Explorer address conformance cases

`cases.json` is the conformance file for the Data Explorer's address grammar, described in Section 4 of [the Explorer design](../../docs/specs/2026-12-07-data-explorer-design.md). Each case is `{ "name", "in", "out" }`: `in` is any path and query, and `out` is its one canonical address.

The cases are evaluated against the fixture in `fixtures/mini`: four states (CT, DC, KY, VA), eight counties, `diabetes` as the default measure, and three measures with no state estimates (`short-sleep`, `bp-medication`, `any-disability`). An address that is canonical for the fixture may not be canonical for another build's data.

Any implementation of the grammar, in any language, must return `out` for every `in`, and must return `out` unchanged when given `out`. The TypeScript implementation in `src/lib/explore/url.ts` is tested against this file by `tests/unit/explore-url.test.ts`.
