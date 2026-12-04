# EpidemiAtlas

**EpidemiAtlas** is a US-based public health data explorer and jurisdiction factbook built for civic and public health practitioners—policy analysts, local health department staff, and journalists. It unifies fragmented federal and state public health datasets onto a single standardized State + County FIPS spine, making spatial discovery and local health benchmarking instantaneous without GIS software or statistical scripting.

---

## Product Architecture

EpidemiAtlas pairs two bidirectionally linked surfaces:

1. **The Data Explorer *(Metric-First Spatial Discovery)***
   - **Dual-View Choropleth Engine**: Defaults to an area-honest **Albers USA Thematic View** (all 50 states + DC with Alaska and Hawaii insets) and toggles or deep-zooms seamlessly into a **Geographic Context View** (`MapLibre GL` + `PMTiles` vector basemap with city, county, road, and water context).
   - **Sub-100ms Exploration**: Keyboard-driven metric switcher (`Cmd/Ctrl + K`), structured domain taxonomy, state and quantile filtering, and quick-inspect comparison drawers.

2. **The Atlas *(Place-First Jurisdiction Factbook)***
   - **Canonical Profiles**: Dedicated, linkable reference pages for all **50 US states + DC (51 pages)** and **~3,144 counties / county equivalents**.
   - **Complete Local Context**: Synthesizes every tracked indicator for a jurisdiction with **Age-Adjusted** and **Crude** prevalence, 95% confidence intervals, three-tier benchmarks (*County* vs. *State* vs. *US*), lightweight SVG locator maps with clickable bordering counties, and ready-to-cite source provenance.

---

## Phased Data Roadmap

| Wave | Domain Focus | Primary Upstream Sources |
| :--- | :--- | :--- |
| **Wave 1 (V1)** | Chronic Diseases, Health Behaviors & Preventive Care | CDC PLACES (BRFSS), US Census Population & NCHS Urban-Rural Spine |
| **Wave 2** | Social Determinants, Demographics & Care Access | US Census ACS (5-Year), CDC/ATSDR SVI, HRSA / County Health Rankings |
| **Wave 3** | Vital Statistics, Mortality & Maternal/Child Health | CDC WONDER / NCHS Mortality & Natality (NVSS) |
| **Wave 4** | Environmental Exposures & Built Environment | CDC Environmental Public Health Tracking, EPA, USDA Food Environment Atlas |
| **Wave 5** | Infectious Diseases & High-Frequency Surveillance | CDC NCHHSTP AtlasPlus, NNDSS, Respiratory Virus & Wastewater Surveillance |

---

## Project Status & Documentation

EpidemiAtlas is currently in **v0.1 (Product Definition & Design)**.

- **[Product Brief (`BRIEF.md`)](./BRIEF.md)**: Full product vision, target personas, V1 scope, Dual-View cartographic principles, sequenced data & capability roadmaps, and risk mitigations.

---

## License

Licensed under the [GNU General Public License v3.0](./LICENSE).
