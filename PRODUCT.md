# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Lead user: local public health staff and planners.** Someone at a county or state health department who is building a Community Health Assessment, a grant narrative or a county board briefing. They need their own jurisdiction's full profile, benchmarked against the state, the US and peer counties, and they will copy figures into a document someone else will scrutinize. When users' needs conflict, this user wins.

Also served:

- **Policy analysts and legislative staff**, who compare many places across a state to decide where funding or programs go.
- **Health and data journalists**, who need one exact county figure, its confidence bounds and its source, on deadline.

None of them has GIS software or a statistics package open. The full personas are in `BRIEF.md` section 3.

## Product Purpose

EpidemiAtlas puts fragmented US public health data on one State + County FIPS spine and serves it two ways: a metric-first map (the Data Explorer) and a place-first factbook (the Atlas) with a page for each of the 50 states, DC and about 3,144 counties.

Success, from the brief: a user finds any county, reads its full chronic disease profile against state and US norms, and verifies the citation in under 15 seconds; or picks an indicator, filters to a state and identifies the highest-burden counties in under 30 seconds.

## Positioning

Every jurisdiction has one canonical, linkable page that shows every tracked indicator with its epidemiological context on the page itself: age-adjusted and crude values, 95% confidence intervals, data year, whether the figure is modeled or surveyed, and a ready-to-cite source. Federal portals hold the same data but split it across tools and bury that context in footnotes.

## Operating Context

- Used at a desk, during working hours, alongside a document being written (an assessment, a grant application, a briefing, a news story).
- Figures leave the site: they are copied into reports, cited, and linked to. A page URL is a citation.
- Readers arrive cold on a single county page from a search engine or a shared link as often as from the home page.
- The data is annual and published by CDC and the Census Bureau; the site is rebuilt when a release changes, not continuously.

## Capabilities and Constraints

- v1.0 data: CDC PLACES modeled estimates at county level, BRFSS survey estimates at state level, Census population and NCHS urban-rural classes. 32 measures in five domains: chronic conditions, health behaviors, preventive care, general health status and disability.
- Not individual medical advice. Not a replacement for R, SAS, Stata or QGIS.
- County figures are **modeled estimates**, not counts or registry data, and must be labeled as such wherever they appear.
- A missing or unpublished value is never shown as zero or as a low value.
- Age-adjusted is the default for comparing places; crude is offered for sizing local caseload.
- Factbook pages are static, load under 25 KB of script (gzipped), and work without JavaScript for reading.
- Stack and data contracts are fixed by `docs/specs/2026-12-03-epidemiatlas-v1-design.md` (Astro, static output on Cloudflare Workers Static Assets).
- Production URL: `https://epidemiatlas.org`.

## Brand Commitments

- **Publisher:** an independent project by an individual, with no institutional affiliation. The site says so, and says it is not a government source.
- **Name:** "EpidemiAtlas". Alternatives were weighed on 2026-12-07 and the name was kept. The identity must not depend on the name's letters, initials or a wordplay on it.
- No logo, colors or typeface exist yet.
- Surface names in use: "Data Explorer", "Jurisdiction Atlas", "Factbook".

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

## Accessibility & Inclusion

WCAG 2.1 AA. Color is never the only carrier of a comparison; every map has a table equivalent; all interaction is keyboard-operable; light and dark schemes both meet contrast.
