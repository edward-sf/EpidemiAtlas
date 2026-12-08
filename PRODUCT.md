# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Lead user: local public health staff and planners.** Someone at a county or state health department who is building a Community Health Assessment, a grant narrative or a county board briefing. They need their own jurisdiction's full profile, benchmarked against the state, the US and peer counties, and they will copy figures into a document someone else will scrutinize. When users' needs conflict, this user wins.

Also served:

- **Policy analysts and legislative staff**, who compare many places across a state to decide where funding or programs go.
- **Health and data journalists**, who need one exact county figure, its confidence bounds and its source, on deadline.
- **People working through an AI assistant** (planned), who ask their own assistant and need the product's figures to arrive with the caveats intact.

None of the first three has GIS software or a statistics package open. The full personas are in `BRIEF.md` section 3.

## Product Purpose

EpidemiAtlas puts fragmented US public health data on one State + County FIPS spine and gives three ways in: start from a place (the Atlas, a factbook with a page for each of the 50 states, DC and about 3,144 counties), from a measure (the Data Explorer, a metric-first map) or from a question (Ask). The same figures, with the same caveats, are offered to AI assistants through an MCP server.

Built so far: the Hub, the Atlas and the first Data Explorer (one measure on a county or state map, a state scope, an urban–rural filter and a range filter; its zoomable view is deferred). Ask, the MCP server and the derived features listed under Capabilities and Constraints are planned; design for them only when their own spec exists.

Success, from the brief: a user finds any county, reads its full chronic disease profile against state and US norms, and verifies the citation in under 15 seconds; or picks an indicator, filters to a state and identifies the highest-burden counties in under 30 seconds.

## Positioning

Every jurisdiction has one canonical, linkable page that shows every tracked indicator with its epidemiological context on the page itself: age-adjusted and crude values, 95% confidence intervals, data year, whether the figure is modeled or surveyed, and a ready-to-cite source. Federal portals hold the same data but split it across tools and bury that context in footnotes.

Anything the product derives itself, such as a list of similar counties, is labeled as its own work and published with a measurement of how reliable it is.

## Operating Context

- Used at a desk, during working hours, alongside a document being written (an assessment, a grant application, a briefing, a news story).
- Figures leave the site: they are copied into reports, cited, and linked to. A page URL is a citation.
- Readers arrive cold on a single county page from a search engine or a shared link as often as from the home page.
- The data is annual and published by CDC and the Census Bureau; the site is rebuilt when a release changes, not continuously.
- More and more, the question goes to an AI assistant first. A general assistant does not know which figures are modeled, which survey year they come from, or which rate type answers the question. The product's data does.

## Capabilities and Constraints

- v1.0 data: CDC PLACES modeled estimates at county level, BRFSS survey estimates at state level, Census population and NCHS urban-rural classes. 32 measures in five domains: chronic conditions, health behaviors, preventive care, general health status and disability.
- Not individual medical advice. Not a replacement for R, SAS, Stata or QGIS.
- County figures are **modeled estimates**, not counts or registry data, and must be labeled as such wherever they appear.
- A missing or unpublished value is never shown as zero or as a low value.
- Age-adjusted is the default for comparing places; crude is offered for sizing local caseload.
- Factbook pages are static, load under 25 KB of script (gzipped), and work without JavaScript for reading.
- Planned derived features: Similar counties (the nearest health profiles anywhere in the country), Honest comparisons (higher, lower, or cannot tell apart, with a plausible range on each rank), Ask the map (a described view becomes an Explorer address) and Methodology answers (from CDC's documents, citing the passage).
- Ask is not a general chatbot. It answers from the product's data and CDC's methodology documents only, and code checks every figure against the data before it is shown.
- No predictions or forecasts, no causal explanations, no single health score, no accounts, and no filling in of missing or suppressed values.
- Derived outputs are computed by the pipeline at build time and are identical from run to run. Only Ask and the MCP server run at request time, and no reading page may depend on them.
- Stack and data contracts are fixed by `docs/specs/2026-12-03-epidemiatlas-v1-design.md` (Astro, static output on Cloudflare Workers Static Assets).
- Production URL: `https://epidemiatlas.org`.

## Brand Commitments

- **Publisher:** an independent project by an individual, with no institutional affiliation. The site says so, and says it is not a government source.
- **Name:** "EpidemiAtlas". Alternatives were weighed on 2026-12-07 and the name was kept. The identity must not depend on the name's letters, initials or a wordplay on it.
- No logo, colors or typeface exist yet.
- Surface names in use: "Data Explorer", "Jurisdiction Atlas", "Factbook". Planned: "Ask".
- Three source labels, never blurred: `Modeled Estimate · CDC PLACES`, `Survey Estimate · BRFSS`, and for anything the product derives, `Computed by EpidemiAtlas`.

## Evidence on Hand

- Real data once the pipeline has run (`uv run pipeline build`); a synthetic four-state fixture in `fixtures/mini/` for development. Any page built from the fixture must say the data is synthetic.
- Source attributions and methodology facts in the spec and in `pipeline/config/sources.yaml`.
- No testimonials, users, partners, endorsements or usage numbers exist. None may be invented.

## Product Principles

1. **Speed is a trust signal.** Pages are pre-built and feel immediate.
2. **The caveat travels with the number.** Adjustment mode, interval, year and estimate type sit next to the figure, in plain language.
3. **Every place gets equal prominence.** A small rural county's page is as complete as a large urban one's.
4. **Honest cartography.** Perceptually ordered, colorblind-safe ramps; diverging color only around a real midpoint; missing data visibly distinct.
5. **A page is a citation.** URLs are stable, and each page states its sources and data build.
6. **Deterministic first.** Where a rule or a template does the job exactly, it is used. A model ships only where it measurably beats that.
7. **No unverified figure.** A number in generated text is checked against the data by code, or the text is not shown.
8. **Measured in public.** Each AI or ML feature publishes how well it works, with the command that rebuilds the result.

## Accessibility & Inclusion

WCAG 2.1 AA. Color is never the only carrier of a comparison; every map has a table equivalent; all interaction is keyboard-operable; light and dark schemes both meet contrast.
