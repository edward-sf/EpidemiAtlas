---
name: EpidemiAtlas
description: A statistical abstract of US county and state health figures, set as numbered tables with headnotes and footnotes.
colors:
  bg-canvas: "#ffffff"
  bg-canvas-dark: "#161616"
  bg-surface: "#f4f4f2"
  bg-surface-dark: "#202020"
  text-primary: "#1a1a1a"
  text-primary-dark: "#e8e6e1"
  text-muted: "#595959"
  text-muted-dark: "#a6a6a6"
  border-subtle: "#8c8c8c"
  border-subtle-dark: "#6e6e6e"
  accent-primary: "#0e5a6b"
  accent-primary-dark: "#6cb8c8"
  tone-favorable: "#0868ac"
  tone-favorable-dark: "#6aaee6"
  tone-unfavorable: "#c2410c"
  tone-unfavorable-dark: "#f08c5c"
  map-adverse-1: "#fef0d9"
  map-adverse-2: "#fdcc8a"
  map-adverse-3: "#fc8d59"
  map-adverse-4: "#e34a33"
  map-adverse-5: "#b30000"
  map-protective-1: "#f0f9e8"
  map-protective-2: "#bae4bc"
  map-protective-3: "#7bccc4"
  map-protective-4: "#43a2ca"
  map-protective-5: "#0868ac"
  map-diverging-1: "#5e3c99"
  map-diverging-2: "#b2abd2"
  map-diverging-3: "#f7f7f7"
  map-diverging-4: "#fdb863"
  map-diverging-5: "#e66101"
  map-missing: "#d9d9d9"
  map-missing-hatch: "#8c8c8c"
typography:
  display:
    fontFamily: "STIX Two Text, serif"
    fontSize: "clamp(34px, 2.4vw + 18px, 50px)"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.012em"
  headline:
    fontFamily: "STIX Two Text, serif"
    fontSize: "23px"
    fontWeight: 700
    lineHeight: 1.2
  brand:
    fontFamily: "STIX Two Text, serif"
    fontSize: "21px"
    fontWeight: 700
  lead:
    fontFamily: "STIX Two Text, serif"
    fontSize: "18px"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "STIX Two Text, serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: "tnum, lnum"
  title:
    fontFamily: "STIX Two Text, serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.2
  rail:
    fontFamily: "STIX Two Text, serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "STIX Two Text, serif"
    fontSize: "15px"
    fontWeight: 400
  note:
    fontFamily: "STIX Two Text, serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  fine:
    fontFamily: "STIX Two Text, serif"
    fontSize: "14px"
    fontWeight: 400
  key:
    fontFamily: "STIX Two Text, serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.3
rounded:
  none: "0"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "14px"
  "4": "22px"
  "5": "32px"
  "6": "56px"
  gutter: "clamp(16px, 4vw, 56px)"
  row-pad-read: "6px"
  row-pad-operate: "3px"
  rail: "250px"
components:
  button:
    backgroundColor: "transparent"
    textColor: "{colors.accent-primary}"
    typography: "{typography.rail}"
    rounded: "{rounded.none}"
    padding: "5px 12px"
  button-hover:
    backgroundColor: "{colors.accent-primary}"
    textColor: "{colors.bg-canvas}"
  button-compact:
    backgroundColor: "transparent"
    textColor: "{colors.accent-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "4px 10px"
  link:
    textColor: "{colors.accent-primary}"
  nav-current:
    textColor: "{colors.text-primary}"
    typography: "{typography.title}"
  input-filter:
    backgroundColor: "{colors.bg-canvas}"
    textColor: "{colors.text-primary}"
    typography: "{typography.rail}"
    rounded: "{rounded.none}"
    padding: "4px 8px"
    width: "min(18rem, 100%)"
  input-search:
    backgroundColor: "transparent"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.none}"
    padding: "4px 0"
  table-caption:
    textColor: "{colors.text-primary}"
    typography: "{typography.headline}"
  table-column-head:
    textColor: "{colors.text-primary}"
    typography: "{typography.label}"
    padding: "5px 0 4px 14px"
  table-cell:
    textColor: "{colors.text-primary}"
    typography: "{typography.body}"
    padding: "6px 0 6px 14px"
  search-dialog:
    backgroundColor: "{colors.bg-canvas}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.none}"
    width: "min(640px, calc(100vw - 2 * 16px))"
  search-option-selected:
    backgroundColor: "{colors.bg-surface}"
    textColor: "{colors.text-primary}"
    typography: "{typography.body}"
---

# Design System: EpidemiAtlas

## Overview

**Creative North Star: "The Statistical Abstract"**

Every page is a page of a national data book: the Statistical Abstract of the United States and the census county data books. Figures sit in numbered tables. Each table says what it measures in a bracketed headnote, carries its caveats as numbered notes underneath, and ends with a source line. A reader at a desk confirms the place, reads the headnote once, scans the table, follows a note mark to its caveat, and copies the figure or the citation.

The page is white paper, near-black ink, one petrol spot color and grey hairlines, set in one serif family (STIX Two Text) with tabular lining figures. Structure comes from rules and type, never from containers: there are no boxes around content, no shadows, no rounded corners and no tinted panels. Density is that of a reference book; the page is wide and the tables use the width.

This world refuses the product dashboard (cards, headline-figure tiles, a sales tone), the magazine story that argues a point, and the alarm (red-heavy pages, places ranked as bad). It may read as institutional; the footer still states the site is independent and not a government source.

**Key Characteristics:**

- One typeface, one spot color, hairline and heavy rules.
- Numbered tables with bracketed headnotes, italic column heads, dot leaders and notes under the table they belong to.
- A caveat that would be a tooltip elsewhere is a note mark here.
- A comparison is always words plus a drawn marker; color only reinforces.
- A missing value is a sentence, never a zero, a dash or a blank.
- Light and dark schemes from the same tokens; pages read without JavaScript (the Data Explorer is the one exception).

**Fixed constraints** (not design choices; do not trade them away):

- Exact UI labels come from the implementation plan. Do not rename "Data Explorer", "Jurisdiction Atlas", "Search places and indicators", "Estimate type", "Age-adjusted", "Crude", "Compared with US", "About this measure", "Copy Citation", "No estimate published" and the like.
- Source labels are never blurred. `Modeled Estimate · CDC PLACES` and `Survey Estimate · BRFSS` are in use; anything the product derives itself (nothing yet) is labeled `Computed by EpidemiAtlas`.
- WCAG 2.1 AA in both schemes.
- Every page reads in full without JavaScript, except the Data Explorer, which says so and points to the Atlas. Elsewhere script only adds search, table filter and sort, and copy-to-clipboard.
- Script on a Factbook page and on the Explorer page stays under 25 KB gzipped.
- Motion only under `prefers-reduced-motion: no-preference`.
- A page built from the fixture carries the synthetic-data notice strip.

## Colors

Black ink on white paper with a single petrol spot color; two comparison tones and the map ramps are the only other colors. Values live in `src/styles/tokens.css` as `light-dark()` pairs; the frontmatter lists the light value under the token name and the dark value under `<name>-dark`.

### Primary

- **Petrol** (`accent-primary`): links, table numbers ("Table 1."), the double rule under the running head and in the search dialog, button outline and text, the focus ring, text selection, the caret, the focal place on a locator map, the focus circle on a benchmark strip, the selected search result's left bar. Nothing else is petrol.

### Secondary

- **Favorable Blue** (`tone-favorable`): comparison badge text and marker when the figure is on the favorable side of the US value.
- **Unfavorable Orange** (`tone-unfavorable`): the same, on the unfavorable side. It is burnt orange, not red, on purpose.
- A comparison that is neither ("Similar to US") uses `tone-neutral`, which is the ink color.

### Neutral

- **Paper** (`bg-canvas`): the page. Also the "inverse" text color on a hovered button and on selected text.
- **Tint** (`bg-surface`): only two uses in the build: the fill of non-focal shapes on a locator map, and the row background of the keyboard-selected search result. It is never a panel or section background.
- **Ink** (`text-primary`): all text, the heavy table rules, the benchmark strip's interval bar and US tick, the search dialog's border.
- **Grey Ink** (`text-muted`): secondary lines under a figure (the 95% interval, "Earlier survey year"), the strip key, the footer, missing-value sentences, placeholders, the state diamond on a strip.
- **Hairline Grey** (`border-subtle`): hairline rules, dot leaders, the strip axis, input borders, map outlines, scrollbar thumb. Row rules between table rows use it at 35% (`color-mix(in srgb, var(--border-subtle) 35%, transparent)`).

### Map ramps (fixed inputs)

Defined in `src/lib/color-scales.ts`; five-class ColorBrewer ramps, all colorblind-safe. They are the same in both schemes and are not to be re-tuned.

- **Adverse sequential** (`map-adverse-1..5`, OrRd): measures where higher is worse.
- **Protective sequential** (`map-protective-1..5`, GnBu): measures where higher is better.
- **Diverging** (`map-diverging-1..5`, PuOr): only around a real midpoint such as the US value.
- **Missing** (`map-missing` with a 1px diagonal hatch in `map-missing-hatch`, 8px tile): a place with no estimate. It must never look like the lowest class.

A map legend lists the five classes in order with their value ranges as text and shows the hatched swatch labelled "No estimate published". The Explorer's legend is described under Components.

### Named Rules

**The One Spot Rule.** Petrol is the only color the interface itself may use. If a new element wants a color, it gets ink, grey ink or petrol.

**The Words First Rule.** A tone never appears without the words that state the comparison and a marker whose shape gives the direction. Removing all color must lose nothing.

**The Paper Rule.** Backgrounds are paper. Sections are separated by rules and space, not by tint.

## Typography

**Display Font:** STIX Two Text (with `serif`)
**Body Font:** STIX Two Text (with `serif`)
**Label/Mono Font:** none distinct; `--font-display`, `--font-sans` and `--font-mono` all resolve to STIX Two Text.

The family is self-hosted as four variable files (roman and italic, latin and latin-ext, weight 400 to 700) in `src/assets/fonts/`, `font-display: swap`. Only weights 400 and 700 are used. The body sets `font-variant-numeric: tabular-nums lining-nums`, so every figure on the site is tabular.

**Character:** a scientific book face used for everything, so the page reads as one printed document. Hierarchy comes from size, bold and italic, never from a second family, capitals or letterspacing.

### Hierarchy

- **Display** (700, `clamp(34px, 2.4vw + 18px, 50px)`, 1.05, -0.012em): the page `h1` only, the place name. `text-wrap: balance`. 50px from about 1333px wide, 34px on phones.
- **Headline** (700, 23px, 1.2): section `h2` and the table caption title. In a caption the "Table N." part is petrol and the name is ink.
- **Brand** (700, 21px): the site name in the running head.
- **Lead** (400, 18px): the one-line facts summary under the `h1`.
- **Body** (400, 17px, 1.5): prose and table cells. Prose is capped at 68ch (`--measure` at read density); 90ch at operate density.
- **Title** (700, 16px, 1.2): headings inside the rail ("On this page", "Bordering counties").
- **Rail** (400, 16px): rail text, the estimate switch, buttons, the filter input, callout lines.
- **Label** (400 italic, 15px): column heads. Spanner heads are 700 roman at the same size.
- **Note** (400, 15px): headnotes, notes blocks, breadcrumbs, the "About this measure" disclosure, the footer, status lines. Italic for the synthetic-data strip, figure captions over the urban–rural bar, and the "continues sideways" line.
- **Fine** (400, 14px): the interval under a figure, the "Earlier survey year" line (italic), the locator caption (italic).
- **Key** (400, 13px, 1.3): the benchmark strip's key only. Nothing else goes this small.

### Named Rules

**The One Family Rule.** No second typeface, no system UI face, no monospace. A figure is distinguished by tabular numerals and alignment, not by a different font.

**The Italic Is Apparatus Rule.** Italic marks the book's apparatus: column heads, figure captions, notices, placeholders and missing-value sentences. Body prose and figures are roman.

**The No Kicker Rule.** No small label sits above a heading. Headings stand alone; no uppercase, no tracked-out text anywhere.

## Layout

**Page frame.** `body` is a column: skip link, running head, optional synthetic-data strip, `main`, footer. There is no page max-width; everything is inset by `--gutter` (`clamp(16px, 4vw, 56px)`). `main` has 26px above and 56px below. A simple page (the 404) is an `h1` followed by paragraphs directly in `main`.

**Running head.** A flex row aligned on the baseline: brand, then a `nav` with the two section links (24px apart), then the search button pushed right. Under it a 4px petrol double rule, full width. The current section is bold ink with no underline. At 640px and below the nav wraps to its own row under the brand and button, and the button shrinks to 15px text with 4px 10px padding.

**Synthetic-data strip.** One italic 15px line, full width, with a hairline under it.

**Factbook grid (state and county pages).** A two-column grid: a 250px rail and a `minmax(0, 1fr)` main column, 56px apart. From 861px to 1439px wide the rail is 200px and the gap 22px, and a county table's Estimate and Compared with US columns tighten to 106px and 268px, so all seven columns are on screen in a 1280px window with no cell gaining a line. Source order is head, rail, body, so the title comes first for reading and focus; grid areas place the rail at the left spanning both rows.

- **Head:** breadcrumb (15px, links separated by " / ", current place as plain text), `h1`, the facts line (a wrapping list of short sentences, each ending in a full stop), and on a state page the urban–rural bar.
- **Rail:** "On this page" contents (an ordered list without markers; table entries read "Table 1. Chronic Conditions"), then the locator figure above a hairline with an italic caption under it ("Figure 1. ..."), then bordering counties (county) or the "Explore ... on Map" link (state). From 861px the rail is sticky 14px from the top and scrolls on its own if taller than the window.
- **Body:** the estimate switch, the tables (56px between them), then closing sections (peers, sources and citation) each capped at `--measure` and separated by 56px.
- **860px and below:** one column in source order: head, rail, body, 22px apart. The locator is capped at 260px wide.

**Explorer (`/explore`).** Source order, which is also the phone order: the `h1`, the controls, the status line, then a two-column grid of `minmax(0, 6fr)` and `minmax(0, 5fr)`, 56px apart, aligned at the top. The left column is the map figure; the right column is the place panel and then the table. In a window at least 861px wide and 520px tall the map figure is sticky 14px from the top, so it stays in view beside a long table; the map's height is capped (`100vh - 16rem`) so the legend and caption fit the window too, and nothing scrolls inside the figure. At 860px and below the grid is one column, 22px apart: map, panel, table. The controls are two wrapping baseline rows (measure, estimate type, level; then state, urban–rural class, range), 32px between controls and 8px between rows, and simply wrap on a phone.

**Spacing scale.** 4, 8, 14, 22, 32, 56px (`--space-1` to `--space-6`). Row padding is 6px at read density and 3px at operate density (`data-density` on `html`; only the Explorer uses operate). Rhythm is tight inside a table and generous between tables.

**Breakpoints.** 640px (running head, phone table columns) and 860px (rail stacks). Indicator tables also use a container query on their own width to show the "continues sideways" line.

**Tables on phones.** A table never reflows into stacked cards. Its wrapper scrolls sideways; see Components.

## Elevation & Depth

Flat. There are no shadows anywhere, no layered surfaces and no blur. The only overlay is the search dialog: a paper rectangle with a 1px ink border over a dimmed backdrop (ink at 55% in light, paper at 75% in dark). Depth is otherwise conveyed by rule weight: a 2px ink rule opens a table or a closing section, 1px ink closes it, hairlines divide.

### Named Rules

**The Rule Weight Rule.** Three weights only: 2px ink (top of a table or ruled list, top of the sources section), 1px ink (under column heads, bottom of a table), and 1px grey hairline (dividers, at 35% between rows). The 4px petrol double rule is reserved for the running head and the search dialog's bar.

## Shapes

Square. `border-radius` is 0 on every element, stated explicitly on buttons, inputs and the dialog. Nothing is enclosed in a box except the things a reader operates: buttons (1px petrol outline), the filter input (1px hairline), the search dialog (1px ink). Content is bounded by horizontal rules only; there are no vertical rules and no cell borders.

Drawn marks are small plain SVG shapes: triangles, a bar, a circle, a diamond, a tick, an arrow of 1.5px strokes. They are drawn, never typed as characters.

## Components

### Links

Petrol, always underlined (1px, offset 0.16em); the underline thickens to 2px on hover. No color change on hover or visited. The brand link and the current section link are ink, bold and not underlined. A link that leaves for the map ends with a drawn 12 by 10px arrow.

### Buttons

- **Shape:** square, 1px petrol outline, transparent background, petrol text, 16px, padding 5px 12px.
- **Hover:** fills petrol with paper text. No transition.
- **Compact:** 15px, 4px 10px (the dialog's "Close"; the header button on phones).
- There is one button style. No filled-at-rest, ghost or icon-only variants exist.
- Any element with the attribute `data-omnibox-open` opens the search dialog, the same as the header button.

### Focus ring and selection

- **Focus:** `:focus-visible` draws a 2px petrol outline offset 3px on every focusable element. The scrolling table region uses offset 2px; the search input 4px. A linked shape on the locator map shows focus as a 3px petrol stroke on the shape itself, because SVG links take no reliable outline.
- **Selection:** petrol background, paper text. Caret is petrol.

### Estimate switch

A `fieldset` with a legend ("Estimate type") and two radio labels in a baseline row. The radios are visually hidden over their labels. The unchecked option looks like a link; the checked one is bold ink with a 2px petrol underline. On Factbook pages it works with CSS only: every figure renders both modes in `data-adj="aa"` and `data-adj="cr"` spans, and the checked radio hides one set. The look is the class `.seg`; the Explorer uses it for its own "Estimate type" and "Level" groups, which are scripted. A disabled option is grey ink with no underline, and the reason it is disabled is written beside the group in italic grey.

### Statistical table

The signature component. Structure, outside in:

```html
<div class="tbl">
  <div class="scroll" role="region" tabindex="0" aria-label="Table 1. Name">
    <table aria-labelledby="t1-name">
      <caption>
        <span class="cap" id="t1-name"><span class="tn">Table 1.</span> Name</span>
        <span class="headnote">[What is measured, in what units, from what source.]</span>
      </caption>
      <thead>…</thead>
      <tbody><tr><th scope="row">…</th><td>…</td></tr></tbody>
    </table>
  </div>
  <div class="notes">…</div>
</div>
```

- **Caption:** left-aligned above the table. "Table N." in petrol, name in ink, 23px bold. Tables are numbered in page order from 1.
- **Headnote:** one 15px paragraph in square brackets under the caption, saying what the figures are (population, unit, adjustment, source of each column, what the ranges are). Optional on a plain listing table.
- **Rules:** 2px ink above the head, 1px ink under the head, 1px ink under the last row, 35% hairlines between rows. No vertical rules, no zebra, no row hover.
- **Column heads:** italic 15px, right-aligned and bottom-aligned, `nowrap`; the first head is left-aligned. A spanner head (`colspan`) is bold roman, centered, with a grey hairline under it, and names the place the columns describe.
- **Row headers:** the first cell of every row is `th scope="row"`, roman weight 400, left-aligned, and may wrap. In a listing table it holds the link to the place.
- **Cells:** right-aligned, baseline-aligned, 14px left padding, row padding 6px. Figures are tabular.
- **Dot leaders:** on indicator tables a 1px dotted grey line runs from the end of the measure name through the Estimate cell to the figure, on the first line only. The name's paper background masks the line behind the text.
- **Second lines:** a figure may carry a 14px grey line under it (the interval, "95% CI 8.3–11.3"); a row header may carry a 15px "About this measure" disclosure.
- **Note marks:** a column head that needs a caveat carries a superscript numbered link to its note. Notes are numbered per table, in column order.
- **Notes block:** directly under the table, 15px, up to 80ch: numbered notes (superscript number, then the sentence), a key line explaining any drawn marks, a sentence defining each missing-value phrase used in that table, and last the source line beginning "Source:".
- **Column grid:** indicator tables use `table-layout: fixed` with one set of column widths per page, so every table on a page lines up. The first column takes what is left.
- **Sideways scroll:** the `.scroll` wrapper is a focusable named region with `overflow-x: auto`. Indicator tables set a minimum width, so on a phone the first column is 230px and Measure plus Estimate fill the screen at rest; the rest scrolls. The caption stays put while the table scrolls. When the table is narrower than its content, an italic line appears in the caption, under the headnote and above the column heads, so it is read before the columns: "This table continues sideways: " followed by the hidden column names. Like the caption, it stays put while the table scrolls.
- **Filter and sort (listing tables):** a square filter input above the table with a grey "Showing n of N" status beside it. Sortable heads become buttons that look like the head text with a dotted grey underline; the sorted column shows a small drawn triangle. Without script the table is simply complete and unsorted.

For a plain listing table (one row per place), the Counties table on a state page is the precedent: caption with number, one header row, a linked row header, right-aligned figures, one source line under it.

### Comparison

A comparison with the US is shown three ways at once, in one cell:

- **Badge:** a 9px drawn marker followed by the words "Above US", "Below US" or "Similar to US". The marker's shape gives direction: triangle up, triangle down, flat bar. Text and marker take the favorable tone, the unfavorable tone or ink. Which side is favorable depends on the measure, and a numbered note under the table says so.
- **Benchmark strip:** a 132 by 16px drawing on a grey axis: a petrol circle for this place with a 2px ink bar for its interval, a grey diamond for the state, an ink tick for the US. Its accessible name states all the values.
- **Key:** under the strip, in 13px grey, each benchmark's marker, label and value as text ("State · BRFSS 10.1%", "US · CDC PLACES 14.0%"), so no value exists only in the drawing.

### Missing values

A missing value is a short sentence in italic grey, left-aligned, spanning the figure columns of its row: "No estimate published". It is never 0, a dash, "N/A" or an empty cell. Each distinct phrase is defined once in the notes block of the table that uses it. On a strip, a missing state benchmark is written in the key ("State · BRFSS: No state survey estimate published"). On a map, the hatched grey fill.

### Ruled lists (the plan's "cards")

Where the plan says cards, this world sets a ruled list: an `h2`, an optional 15px note, then a list with a 2px ink rule above, 1px ink below and 35% hairlines between items. Each item is one baseline row: a link at the left, grey 15px detail at the right ("Population 320,154", "Neighboring state"). No box, no background, no image. An empty list is replaced by one sentence ("No bordering counties.").

The rail's contents list is the lighter form: no rules, 3px between items, links only. A short definition list sets a bold term ending in a full stop followed by its sentence on the same line.

### Figures

- **Locator map:** an SVG of real boundaries. Non-focal shapes are tint with grey outlines; neighbors are paper with ink outlines and are links; neighbors in another state are dashed ink outlines with no fill; the focal place is solid petrol. Caption below in italic 14px: "Figure 1. Place within Larger Place."
- **Urban–rural bar:** a 12px-high bar of petrol segments shaded by opacity from most urban (full) to most rural, with the caption above and a wrapping key of class names and percentages below. Every share is written as text.
- Figures are numbered on a page like tables.

### Explorer controls

Native controls with a visible label to the left of each, 16px. A `select` and a number input are square, 1px hairline border, paper background, ink text, padding 3px 6px, like the filter input. Checkboxes are native, 15px, with `accent-color` petrol and the label to the right; a group of them is a `fieldset` whose legend sits on the same line. All controls are disabled until the page has its data. Under the controls a 15px grey status line states the result in words ("Showing 16 of 159 counties in Georgia.") and is a live region; while a file loads it reads "Loading the map and its figures.", and that sentence is in the page before any script runs. A From and To pair that is not a range is refused in one italic 15px sentence beside the fields when Enter is pressed or focus leaves the pair; focus is never pulled back. A control that does not apply (urban–rural class and percentile ranges at state level) is hidden, not greyed.

### Explorer map figure

An inline SVG of real boundaries on the Albers frame, under a hairline, with one `path` per place. It is one image with a label naming the measure, estimate type and scope; its shapes are not focusable, and the table is the keyboard path to every place.

- **A place has one of three states, which must not be confused.** *Has a value and is inside the scope and filters:* a ramp fill with a 0.5px paper outline. *No estimate:* the hatch over grey. *Outside the scope or filter:* no fill, a 0.5px grey hairline outline only.
- **Loading or refused:** every place is an outline (`fill="none"`, never a missing fill, which paints black), the legend and caption are empty, and while loading the image is marked busy. No name of the previous measure stays on the page.
- **Pointer:** a place that can be selected shows the pointer cursor; a county outside the state in scope does not, and a click on it does nothing.
- **State borders** are 1px ink, drawn over the places. Strokes keep their width when a state is framed, and the hatch tile stays 8px.
- **Selected place:** its outline again, drawn last: a 2.5px petrol stroke over a 5px paper halo, no fill.
- **A state scope** frames the map on the state's bounds with an 8% margin; other states' counties stay as outlines.
- **Readout:** one 15px line under the map, reserved even when empty, naming the place under the pointer: name, value or "No estimate published", population. It is hidden from screen readers; the table carries the same figures.
- **Legend:** a wrapping row of 14px square swatches, each followed by its text: the five classes in order with their value ranges, the hatched swatch "No estimate published", and, when a scope or filter is active, an outlined empty swatch "Not in this view". Under it a 15px grey line names whose quintiles the classes are ("Classes: quintiles of US counties").
- **Caption:** italic 14px, "Figure 1. Measure by county, age-adjusted, 2023 survey; 187 counties use an earlier survey year. Modeled Estimate · CDC PLACES."

### Explorer place panel

Opened by a 2px ink rule and closed by a 1px ink rule, with no box or tint. An `h2` names the selected place ("Clay County, Georgia") or, with nothing selected, the measure. Under it, 16px: a facts sentence line as on a Factbook head; "Outside the current filter." in italic when that is so; then figures set as the short definition list (a bold term ending in a full stop, then its sentence on the same line): "Age-adjusted" and "Crude" (the active one first), each with its interval in grey, its source label and survey year; then "Compared with US" (the badge and the US figure), the state's figure, "Rank" and "National position" for the active estimate type. A missing figure is its italic grey sentence. Last, a row with the "View full Factbook" link and compact buttons ("Show counties", "Clear selection").

### Explorer table

The statistical table as a plain listing: caption "Table 1. Counties in Georgia", a bracketed headnote, sortable heads, a source line. The row header is a button that selects the place: it looks like a link, and when pressed it is bold ink with a 2px petrol underline, like the switch's checked option. The value cell carries the interval and any "Earlier survey year" line under the figure; rows are top-aligned. The urban–rural class cell may wrap to two lines. The first 50 rows are drawn, followed by a "Show all N" button; a list of 60 or fewer is shown whole. "Show all" lasts until the list changes (another measure, estimate type, scope or filter), then the table is back to 50 rows. An empty result is one sentence in the notes: "No place is inside this filter."

### Search dialog

A native `dialog`, up to 640px wide, 32px from the top, paper with a 1px ink border and square corners. The top bar holds a 20px input with only a grey bottom rule and an italic grey placeholder, and a compact "Close" button, over the petrol double rule. Results are grouped under italic grey group names with an ink rule; each result is a row with the name at left and grey 15px detail at right, a grey hairline under it. The keyboard-selected row is bold on tint with a 3px petrol bar at its left edge. A 15px italic grey status line reports counts. The list shows at most eight places; when more match, the line says how many and how to narrow them ("8 of 20 places, 0 indicators. Add a state to narrow the list, for example “clay, mo”.").

### Sources and citation

A closing section opened by a 2px ink rule: a bulleted source list, short method sentences, then the suggested citation set with a hanging indent after an italic lead-in, and a "Copy Citation" button with a status line beside it.

### Footer

A hairline, then three 15px grey lines: sources, the data build id, and the independence statement.

### Motion

The only motion is the browser's cross-document view transition, enabled inside `prefers-reduced-motion: no-preference`. There are no hover transitions, no entrance animations and no scroll effects. State changes are instant.

### Dark scheme

`color-scheme: light dark` on the root with `light-dark()` token pairs; the scheme follows the system and there is no toggle. Nothing is restyled per scheme: the same rules resolve to dark paper (#161616), warm light ink, a lighter petrol and lighter tones. Map ramps and the missing fill do not change. New work uses tokens only, so it gets dark for free; a raw hex in a component breaks it.

## Do's and Don'ts

### Do:

- **Do** number every table and figure and give each table a caption; add a bracketed headnote whenever the figures need a unit, population or source stated.
- **Do** put a caveat in a numbered note under the table it belongs to, with a mark on the column head.
- **Do** end a table with its source line.
- **Do** state every comparison in words with a drawn marker, and write every value shown in a drawing as text nearby.
- **Do** write a missing value as a sentence and define the sentence in the notes.
- **Do** mark the first cell of each row as a row header.
- **Do** let wide tables scroll sideways inside a focusable, named region.
- **Do** use the tokens for every color and the six spacing steps for gaps.
- **Do** keep source order as reading order: title first, then navigation aids, then content.
- **Do** separate with rules in the three weights and with space.

### Don't:

- **Don't** draw a box, border or background around a group of content. No cards, tiles or panels.
- **Don't** use shadows, blur or gradients.
- **Don't** round a corner. Radius is 0 everywhere.
- **Don't** put a small label above a heading, and don't set text in capitals or with added letterspacing.
- **Don't** type a character to stand in for an icon (arrows, triangles, check marks, bullets used as markers). Draw the mark as SVG or use words.
- **Don't** let color be the only carrier of a meaning.
- **Don't** show a missing value as 0, a dash or a blank, or shade it like a low class on a map.
- **Don't** add a second typeface, a third weight or a color outside the tokens and the map ramps.
- **Don't** use red, or rank places as good and bad; a rank states position and which end is the highest value.
- **Don't** make a headline-figure tile: a large number in isolation without its interval, year and source.
- **Don't** reflow a table into stacked blocks on a phone.
- **Don't** animate anything outside `prefers-reduced-motion: no-preference`, and don't make reading depend on script (the Explorer is the one stated exception).
- **Don't** set a `fill` in CSS on a map shape: a place takes its colour from its `fill` attribute, which any CSS declaration overrides.
- **Don't** reword a UI label that the implementation plan fixes.
