---
version: 1
slug: "src-pages-atlas-state-county-astro"
primary_target: "src/pages/atlas/[state]/[county].astro"
related_targets: ["src/pages/atlas/[state]/index.astro","src/pages/atlas/index.astro","src/pages/index.astro"]
---

# County Factbook page

**Scope:** `/atlas/[state]/[county]`, about 3,144 pages. The state Factbook, the Atlas directory and the Hub inherit this world. **Mode:** Read.

**Reader and job:** a local health department planner at a desk, in office light, with an assessment or grant document open in the next window. They came for their county's figures and will copy them out. Their question: what is the figure, how sure is it, and how does it compare with the state and the US?

**Content:** every tracked indicator in three domains, each with estimate, 95% interval, state and US benchmarks, rank in state, comparison with the US, and data year; a locator map; bordering counties; sources and a ready-to-cite line.

**Constraints:** exact UI labels and data rules come from the Leg 2 plan and the v1 spec. Reads without JavaScript. Under 25 KB gzipped script. WCAG 2.1 AA in light and dark.

**Must not feel like:** a product dashboard (cards, headline tiles, a sales tone), a magazine story that argues a point, or an alarm (red-heavy, ranked as bad places). Reading as institutional is acceptable; the page still states it is independent and not a government source.

**Chosen sketch:** `docs/design/county-factbook-direction.html`. The build matches its arrangement, palette, type and density. It is one desktop viewport; the build owes the responsive page, everything below the fold, dark scheme and every state.

**Memorable moment:** a caveat that would be a tooltip elsewhere is a footnote mark here, and the footnote sits under the table it belongs to.

**Unresolved:**

- Dark scheme values for paper, ink and the spot color.
- How the seven-column table reflows on a phone.
- How this world is expressed on the Hub map and, in Leg 3, in the Data Explorer's controls.
- The locator map in the sketch is a rough drawing; the build uses real geometry.

## Direction contract

**THESIS:** A county page is a page of the national data book: numbered tables, headnotes, footnotes. It refuses the category's card grid with headline-figure tiles.

**OWN-WORLD:** White paper, near-black ink (#1a1a1a), one petrol spot color (#0e5a6b) for links, table numbers and the masthead's double rule, grey hairlines (#8c8c8c). STIX Two Text throughout, with tabular lining figures. Tables carry a heavy top rule, spanner heads, italic column heads, dot leaders from label to figure, and superscript footnote marks. No cards, no shadows, no rounded corners. Favorable (#0868ac) and unfavorable (#c2410c) tones and the map ramps are the only other colors.

**STORY:** The reader confirms the place, reads the bracketed headnote once to learn what is measured, scans one table per domain, follows a footnote mark to its caveat, and copies the figure or the citation.

**FIRST VIEWPORT:** A running head (brand, two section links, search) over a petrol double rule. Left rail, 250px: numbered contents ("Table 1. Chronic conditions"…), the locator figure with an italic caption, bordering counties. Main column: breadcrumb, "County, State" at about 50px, a one-line summary of population, area, urban–rural class and FIPS, the Age-adjusted / Crude switch, then Table 1 with its headnote. Primary action: the contents rail and the switch.

**FORM:** The Statistical Abstract of the United States and census county data books; position 1 of 7 on the grounded list, chosen by the user over the assigned direction. seed:45ce443a6748c483

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
