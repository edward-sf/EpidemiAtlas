---
name: EpidemiAtlas
description: US county and state health figures printed as facts labels, in black ink on white with one heavy grotesque.
colors:
  text-primary: "#000000"
  text-primary-dark: "#f5f5f5"
  bg-canvas: "#ffffff"
  bg-canvas-dark: "#0b0b0b"
  bg-surface: "#ececec"
  bg-surface-dark: "#242424"
  text-muted: "#595959"
  text-muted-dark: "#a6a6a6"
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
  map-missing: "#d9d9d9"
  map-missing-hatch: "#8c8c8c"
typography:
  display:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(40px, 7vw, 84px)"
    fontWeight: 900
    lineHeight: 0.92
    letterSpacing: "-0.03em"
  headline:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "clamp(28px, 3.4vw, 44px)"
    fontWeight: 900
    lineHeight: 1
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "19px"
    fontWeight: 800
    lineHeight: 1.15
  row-name:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "17px"
    fontWeight: 800
    lineHeight: 1.2
  figure:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "19px"
    fontWeight: 900
    lineHeight: 1.1
    fontFeature: '"tnum", "lnum"'
  body:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.5
  row:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.3
  label:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 700
    lineHeight: 1.2
  column-head:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "13.5px"
    fontWeight: 800
    lineHeight: 1.2
  note:
    fontFamily: "Archivo, Helvetica Neue, Arial, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  none: "0px"
spacing:
  space-1: "4px"
  space-2: "8px"
  space-3: "14px"
  space-4: "22px"
  space-5: "32px"
  space-6: "56px"
  bar: "18px"
  bar-m: "8px"
components:
  label-box:
    backgroundColor: "{colors.bg-canvas}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.none}"
    padding: "clamp(6px, 1vw, 10px) clamp(10px, 2vw, 22px) clamp(8px, 1.2vw, 14px)"
  button-outline:
    backgroundColor: "{colors.bg-canvas}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.none}"
    padding: "5px 12px"
  button-outline-hover:
    backgroundColor: "{colors.text-primary}"
    textColor: "{colors.bg-canvas}"
  plate:
    backgroundColor: "{colors.text-primary}"
    textColor: "{colors.bg-canvas}"
    rounded: "{rounded.none}"
    padding: "8px 12px"
  plate-hover:
    backgroundColor: "{colors.bg-canvas}"
    textColor: "{colors.text-primary}"
  segment:
    backgroundColor: "{colors.bg-canvas}"
    textColor: "{colors.text-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "4px 9px"
  segment-checked:
    backgroundColor: "{colors.text-primary}"
    textColor: "{colors.bg-canvas}"
  segment-disabled:
    backgroundColor: "{colors.bg-canvas}"
    textColor: "{colors.text-muted}"
  field:
    backgroundColor: "{colors.bg-canvas}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.none}"
    padding: "5px 9px"
  badge-favorable:
    textColor: "{colors.tone-favorable}"
  badge-unfavorable:
    textColor: "{colors.tone-unfavorable}"
  badge-neutral:
    textColor: "{colors.text-primary}"
---

# Design System: EpidemiAtlas

## Overview

**Creative North Star: "The Facts Panel"**

Every page is printed as the one data panel every American already reads: the Nutrition Facts and Drug Facts label. A place's health figures sit in a black box on a white ground, under a title fitted to the box, divided by bars of fixed weight, with bold figures set right in fixed columns, indented sub-rows for the particulars, and a footnote closing every panel. The Hub is a label for one county beside the United States; a Factbook is a full label for a state or county; the Data Explorer is a label whose rows are controls.

The system is dense and flat. Hierarchy comes from the weight of the type and the weight of the rule above it, not from colour, tint, depth or whitespace. Ink is the only colour of text, rules, fills and focus. Hue is kept for two jobs where it carries data: the classes of a map and the verdict of a comparison.

The look is borrowed from a federal label, so the site says in its running head and its footer that it is independent and not a government source.

**Key Characteristics:**
- White ground, black ink; a near-black ground and near-white ink in the dark scheme.
- One family, Archivo, upright only, from regular (400) to black (900).
- Rules of fixed weight: an 18px bar, an 8px bar, hairlines, and a 4px box around a label.
- Square corners and no cast shadows anywhere.
- Hover, selection and pressed states print in reverse (ink ground, ground-coloured text), at once.
- Colour only in map classes and comparison badges; a missing estimate is hatched and said in words.
- A footnote under every panel names the estimate type, the source and the survey year.

## Colors

Black on white, with hue admitted only where it encodes a figure.

### Primary
- **Label Ink** (`text-primary`): all text, every rule and box, link underlines, plates, the focus ring, the selected place's outline on a map, and the marks of the comparison strip. `--border-subtle` and `--accent-primary` are aliases of this colour: the two names are kept for what they say where they are used, and neither introduces a second value.

### Secondary
- **Favorable Blue** (`tone-favorable`) and **Unfavorable Orange** (`tone-unfavorable`): the text and drawn marker of a comparison badge ("Above US", "Below US"). A badge that is neither is ink (`--tone-neutral`, an alias of ink). The marker's shape gives the direction (triangle up, triangle down, bar) and the words give the verdict, so the tone is never the only carrier.

### Tertiary
- **Adverse ramp** (`map-adverse-1` to `map-adverse-5`, ColorBrewer OrRd) and **Protective ramp** (`map-protective-1` to `map-protective-5`, ColorBrewer GnBu): the five classes of a choropleth, chosen by the measure's polarity. They are fixed in `src/lib/color-scales.ts`, are the same in both schemes, and appear only in the maps and their keys.
- **Missing Fill and Hatch** (`map-missing`, `map-missing-hatch`): a diagonal hatch over a light grey for a place with no published estimate, on the map and in its key.

### Neutral
- **Label Ground** (`bg-canvas`): the page and every box, field and menu; also the colour of text on an ink plate.
- **Locator Grey** (`bg-surface`): the fill of places that are not the subject in a Factbook's locator map. It has no other use.
- **Unavailable Grey** (`text-muted`): the text and dashed border of a choice that cannot be made. Readable content is never set in it.

### Named Rules
**The Ink Rule.** Text, rules, links, fills and focus are ink. There is no accent hue; a link is known by its 2px underline and an action by its plate.

**The Two Places Rule.** Hue appears in maps and in comparison badges and nowhere else. Each time it does, a shape, a label or a table carries the same information.

**The Hatch Rule.** A missing estimate is never a zero, a dash, a blank or the palest class. On a map it is hatched; in a row it is the sentence "No estimate published".

## Typography

**Display Font:** Archivo (with Helvetica Neue, Arial, sans-serif)
**Body Font:** Archivo (the same family; `--font-display` and `--font-sans` hold one stack)

**Character:** One heavy American grotesque doing every job by weight. Archivo is self-hosted as a variable font (weights 100 to 900, SIL Open Font License) with an upright style only; the build uses 400, 500, 600, 700, 800 and 900.

### Hierarchy
- **Display** (900, clamp(40px, 7vw, 84px), 0.92, -0.03em): a page's or label's title. Inside a label it is sized against the box, not the window: a Factbook head is clamp(38px, 6.6cqi, 84px), the Explorer's clamp(34px, 5cqi, 60px), the Hub's clamp(40px, 14.7cqi, 118px) at 0.88.
- **Headline** (900, clamp(28px, 3.4vw, 44px), 1, -0.02em): section headings and the name of a panel of rows. Narrow panels step down to clamp(22px, 2.4vw, 30px).
- **Title** (800, 19px, 1.15): headings inside a panel and the small-print section on the Hub.
- **Row name** (800, 17px, 1.2): the name of a measure at the head of its row.
- **Figure** (900, 19px, 1.1, tabular lining numerals): a place's own estimate. Benchmark figures beside it are the same size at 500.
- **Body** (400, 16px, 1.5): running text, held to 68ch on reading pages and 90ch on the Explorer.
- **Row** (500, 15px, 1.3): table cells, list rows and panel text.
- **Label** (700, 15px, 1.2): controls, choices and status lines.
- **Column head** (800, 13.5px, 1.2): table heads, with the source label under a place's name at 500, 12.5px.
- **Note** (400, 13.5px, 1.4): footnotes, headnotes, intervals and captions, in a range of 13px to 14.5px.

The Hub's label does not take these sizes. Every size in it but the title is a multiple of one unit defined in the component: a hundredth of the box's width, capped by the window's height so the label closes its footnote inside the first screen. Each is clamped (rows 19px to 31px, intervals 14px to 19px, the footnote 13px to 14.5px).

### Named Rules
**The One Face Rule.** One family, upright. Emphasis is a heavier weight. No italic file is shipped, so an italic would be a slanted fake.

**The Open Black Rule.** The black weight closes up its word spaces at display sizes. Wherever 900 is set large it gets negative tracking (-0.02em to -0.035em) and positive word spacing (0.06em to 0.1em).

**The Column Numerals Rule.** Figures compared down a column take tabular lining numerals through the `.num` class. Digits in a sentence keep their own widths.

## Layout

The page keeps a measure of 1296px. The gutter is `max(clamp(16px, 5vw, 72px), (100vw - 1296px) / 2)`, so past a 1440px window the margins take the rest and a label never stretches. The running head, every bar and the closing bar all keep to that gutter.

A page is a stack of panels. A panel opens with a rule across its full width and a heading set close under it (10px to 14px); panels are 32px or 56px apart. The spacing scale is short (4, 8, 14, 22, 32, 56px) and rows are tight: 4px to 7px above and below a line.

**The rule weights**, as built:
- **18px bar** (`--bar`): opens a panel of the page, and divides a label's head from its body.
- **8px bar** (`--bar-m`): opens a part within a panel (a domain's rows, a list, the citation), closes the Hub label's table, and closes the page above the footer.
- **4px**: the box around a label and around the search dialog; the border of the Hub's three large plates; the underline of the current section in the running head.
- **3px**: text field borders, plate borders, the focus ring, the outline of the selected place on a map.
- **2px**: the rule under a label's title, the rules above and below a table's column heads and under its last row, the borders of outline buttons, choices, menus and checkboxes, link underlines, and the rule between groups of rows.
- **1px hairline**: between rows.

Figures are set right in columns of fixed width, so heads do not move when rows change. A Factbook panel fixes eight columns (62px to 148px each) and gives the measure what is left; the table keeps a minimum width (1096px for a county, 900px for a state) and scrolls sideways inside its region below that, with a line in the caption saying so. On a phone the row's name stays pinned at the left.

Responsive behaviour: the Hub runs two columns (65.6% and 30.9%) from 1041px and one below; the Explorer's map and panel sit side by side above 860px; 640px is the phone breakpoint for the running head, tables and checkbox groups. Labels answer their own width by container query (the Factbook head stacks under 720px; the Hub label re-cuts its columns under 480px).

Pages are marked `data-density="read"` or `"operate"`; the mark sets the text measure and the row padding of search results.

### Named Rules
**The Bar Rule.** A rule's weight states the rank of what it opens: 18px for a panel of the page, 8px for a part of a panel, a hairline for a row. Space alone never divides two panels.

**The Footnote Rule.** Every panel of figures closes with a note at footnote size that names the estimate type, the source and the survey year.

**The Fixed Column Rule.** Figures are right-aligned in fixed columns; a table that does not fit scrolls sideways and says so, it does not reflow its columns.

## Elevation & Depth

The system is flat. Nothing casts a shadow, nothing is layered by tint, and nothing is blurred. The search dialog and the Hub's county list are the only things that sit over the page: each is a ground-coloured box with an ink border (4px and 3px), and the dialog dims the page behind it with a flat veil of ink at 55% (ground at 75% in the dark scheme).

### Named Rules
**The Flat Print Rule.** Depth is a border, never a shadow. The one `box-shadow` in the code is a 1px inset line that draws a hairline at the edge of a pinned table column.

## Shapes

Every box, button, field, menu, checkbox and dialog has square corners (0px radius). Borders are solid ink at the weights listed under Layout; the only dashed lines are the border of a choice that cannot be made and the outline of a neighbouring county in another state.

Marks are drawn, not typed: arrows are stroked paths, a sorted column and a menu carry a solid triangle, a checkbox is an ink square with the tick cut out of it, and a comparison badge carries a triangle or a bar. Round forms appear only as data marks: the dot for a place's figure on a comparison strip.

### Named Rules
**The Square Rule.** No rounded corners on anything a visitor can press, type in or read from.

## Components

Controls are plain and heavy: a bordered box at rest, a block of ink under the pointer or once chosen. No state change is eased; there are no transitions in the build.

### Buttons
- **Shape:** square (0px), solid ink border.
- **Outline button** (running-head search, dialog close, "Clear selection"): ground fill, ink text at 700 16px, 2px border, 5px 12px padding.
- **Plate** (the way on: "Open the full label", "View full Factbook", "Copy citation", the 404 search): ink fill, ground-coloured text at 800 17px, 3px border, 8px 12px padding, usually with a stroked arrow at the right. The Hub's three ways in are the same plate at display size (900, clamp(26px, 10cqi, 40px), 4px border).
- **Hover / Focus:** hover swaps fill and text at once. Focus is a 3px ink outline offset 3px, on every focusable thing.

### Choices
- **Style:** a radio group set as a row of plates (2px border, 4px 9px, 700 15px) after a label at 800.
- **State:** the chosen plate and the plate under the pointer print in reverse. A choice that cannot be made keeps its plate in Unavailable Grey with a dashed border, and its reason is written beside it.
- **Checkbox and menu:** drawn square with a 2px border; ticked is an ink box with the tick cut out; the menu's arrow is a solid triangle.

### Labels and panels
- **Label:** a 4px ink box, ground fill, no shadow, padded clamp(6px, 1vw, 10px) by clamp(10px, 2vw, 22px). Inside: a title with a 2px rule under it, serving-style fact lines (name left, amount right at 800), an 18px bar, then panels.
- **Panel of rows:** an 8px bar, a caption at headline size with a headnote, column heads between 2px rules, rows on hairlines, a 2px rule under the last row, then the footnotes.
- **Row:** the measure's name at 800 with "About this measure" under it; each figure over its 95% interval; indented sub-rows (16px to 1.3em) for particulars.
- **Lists under a label** (bordering counties, peers, sources): their own panel under an 18px bar, rows on hairlines.

### Inputs / Fields
- **Style:** ground fill, 3px ink border, square, 500 weight text. The Explorer's compact number fields and menus use 2px.
- **Focus:** the 3px ink outline.
- **Error / status:** a sentence at 700 beside or under the field, in ink.

### Navigation
- **Running head:** the name at 900 20px, two section links and the line "Not a government source" at 700, and the search button at the right. There is no rule under it: a label's box is the first line on the page. The current section's underline is 4px. Below 860px the independence line is dropped (the footer still says it); below 640px the links take their own line.
- **Links:** ink with a 2px underline; under the pointer a link prints in reverse.
- **Footer:** opens with an 8px bar; sources, the data build and the independence statement at 14px.

### Comparison badge and strip
The badge is a drawn marker and words ("Above US", "Below US", "Similar to US") at 800, in a tone. The strip under it draws the row: the place's figure as an ink dot on its interval (a 4px line), the state as an open diamond, the United States as a 2px tick, on a 1px axis. All of the strip is ink.

### Maps
A choropleth takes its five class colours from the fixed ramps; places carry a 0.5px ground-coloured stroke, state borders 1px ink, the selected place a 3px ink outline over a 6px ground-coloured halo. The key is a row of 14px swatches outlined in ink, with the hatched swatch for no estimate. A Factbook's locator map uses no hue: the subject is ink, the rest Locator Grey. A state's urban–rural bar uses none either: its six classes are ink at stepped opacity, from 100% for the most urban down to 20%.

### The reprint (Hub label)
Choosing a county reprints its column. Each county cell arrives in turn as a solid ink block and then settles to its figure: 90ms per cell in a single step, 55ms apart, with no fade. With reduced motion the column changes at once.

## Do's and Don'ts

### Do:
- **Do** set text, rules, links, fills and focus in ink, and reverse them (ink fill, ground-coloured text) for hover, chosen and pressed.
- **Do** open every panel with a bar whose weight states its rank: 18px for a panel of the page, 8px for a part within it, a hairline between rows.
- **Do** put a place's figures in a 4px box with its title fitted to the box's width.
- **Do** set figures right in fixed columns with the `.num` class, the place's own figure at 900 and benchmarks at 500, each over its interval.
- **Do** close every panel of figures with a footnote naming the estimate type, the source and the survey year.
- **Do** open the word spaces and tighten the tracking wherever the black weight is set large.
- **Do** carry every comparison in words and a shape as well as a tone, and give every map a key and a table.
- **Do** keep both schemes: every colour is a `light-dark()` pair with a light-only fallback, and the map ramps are the same in both.

### Don't:
- **Don't** add an accent hue. Hue belongs to map classes and comparison badges only.
- **Don't** round a corner or cast a shadow; a box over the page is a ground-coloured box with an ink border.
- **Don't** use italic, or a second typeface.
- **Don't** fade or ease a state change in a page; states change at once and the reprint moves in whole steps.
- **Don't** set readable content in Unavailable Grey; it is for a control that cannot be used.
- **Don't** show a missing estimate as a zero, a dash, a blank or a pale class.
- **Don't** change the map ramps or the hatch, or use them outside a map and its key.
- **Don't** let a table reflow its columns to fit; it scrolls sideways and says so.
- **Don't** take the Hub label's sizes for a shared type ramp; they belong to that component's own unit.
