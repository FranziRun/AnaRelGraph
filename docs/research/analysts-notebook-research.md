# Analyst's Notebook research notes

Prototype goal: keep the familiar analyst workflow from i2 Analyst's Notebook while building a lightweight web app for demos.

## Local corpus

The project now contains a local research corpus in `docs/research/sources/`:

- Official PDF: `i2-analysts-notebook-10.1.0.pdf`
- Extracted PDF text: `i2-analysts-notebook-10.1.0.txt`
- Focused HTML pages on getting started, items, import formats, centrality, connecting networks, layouts, search, matching, and chart surface.

The implementation should use these files as working notes only. Avoid copying long proprietary text into app UI or public documentation.

## Public sources reviewed

- i2 Analyst's Notebook product page: https://i2group.com/solutions/i2-analysts-notebook
- i2 docs, getting started: https://docs.i2group.com/anb/10.1.2/anb_get_started.html
- i2 docs, chart items: https://docs.i2group.com/anb/10.0.2/chart_items.html
- i2 docs, data model: https://docs.i2group.com/anb/10.1.0/items.html
- i2 docs, import data: https://docs.i2group.com/anb/10.1.0/import_data.html
- i2 docs, import formats: https://docs.i2group.com/anb/10.1.2/import_formats.html
- i2 docs, centrality: https://docs.i2group.com/anb/10.0.2/sna_centrality.html
- i2 docs, connecting network: https://docs.i2group.com/anb/10.1.2/find_connecting_network_process.html
- i2 docs, analytical layouts: https://docs.i2group.com/anb/10.1.2/analytical_chart_layouts.html
- i2 docs, search: https://docs.i2group.com/anb/10.1.2/searching_items.html
- i2 docs, matching: https://docs.i2group.com/anb/10.1.2/finding_matches.html

## Functional takeaways

Analyst's Notebook is centered on a chart surface where entities and links are the primary working objects. The analyst workflow is not only visualization: it combines import, search, layout, filtering, link analysis, temporal review, and presentation-ready snapshots.

For this prototype, the right equivalence is functional rather than pixel-perfect:

| Analyst's Notebook pattern | Prototype equivalent |
| --- | --- |
| Chart surface | Full-screen WebGL graph canvas |
| Entities and links | Graphology nodes and edges with typed attributes |
| Item properties | Right-side inspector panel |
| Analyze tab | Compact top toolbar and side analysis actions |
| List Most Connected | Ranked degree/centrality panel |
| Find Connecting Network | Shortest-path and connecting-subgraph action |
| Social Network Analysis | Community coloring and centrality metrics |
| Timeline/Time Wheel | Time filter for temporal dataset |
| Import specifications | Dataset converter scripts |
| Snapshots and chart presentation | Saved views plus PNG export in later milestone |

## Feature coverage matrix

| Area | i2 behavior to preserve | Prototype priority | Current P0 status |
| --- | --- | --- | --- |
| Chart surface | Central visual workspace with selectable entities and links | P0 | Partial: graph canvas, selection, inspector |
| Entities and links | Real-world objects and typed relationships with properties | P0/P1 | Partial: generic person/mailbox entities and relationship/message links |
| Import | File-driven creation of entities and links via specifications | P1 | Partial: scripted SNAP conversion only |
| List Most Connected | Rank inbound/outbound/highly linked entities | P1 | Partial: degree ranking |
| Find Connecting Network | Find bridging entities and pathways between selected entities | P2 | Missing |
| Social Network Analysis | Degree, betweenness, closeness, eigenvector, link weights | P2 | Missing except precomputed degree |
| Layouts | Peacock, Grouped, Circular, hierarchy, minimize crossed links | P1/P2 | Partial: static generated coordinates only |
| Search | Search chart items and properties | P1 | Partial: label/id search only |
| Matching/duplicates | Find potential duplicate entities and merge/connect | P3 | Missing |
| Highlight/focus | Highlight connected items and focus on items of interest | P1 | Partial: one-hop highlighting |
| List views | Tabular list of items, links, records, connections | P2 | Missing |
| Statistical views | Histograms/bar charts linked to chart selection | P3 | Missing |
| Conditional formatting | Rule-driven styling based on properties/attributes | P2/P3 | Missing |
| Time Wheel | Recurring temporal activity view | P3 | Missing |
| Activity View | Timeline rows for selected entities and related activity | P3 | Missing |
| Mapping | Map geospatial chart items | P3 optional | Missing |
| Publication/export | Prepare, present, print/copy images | P4 | Missing |

## Revised minimum feature set

For a credible demo, the prototype should not stop at a force-directed graph. The next development pass should add:

- a more explicit Analyst's Notebook style workbench: chart surface, toolbar, left analysis/search panel, right item inspector;
- entity/link type metadata with visible icons or visual coding;
- import status and dataset provenance, mirroring the import-driven chart workflow;
- List Most Connected with inbound/outbound/all toggles;
- connected-neighborhood highlighting and a "copy to focused chart" style action;
- at least one layout mode beyond static placement: grouped/community and circular/radial;
- shortest path or connecting network between selected entities;
- basic temporal filter for email data before deeper Time Wheel work.

## Interface direction

The app should feel familiar to an analyst:

- central chart first, no landing page;
- dense toolbar with icon buttons and dataset selector;
- left panel for search, filters, and analysis commands;
- right panel for selected-item details;
- restrained professional visual style, not a marketing dashboard;
- stable graph viewport with readable labels only when useful.

The UI should still be web-native and modern: fast, cleaner spacing, strong focus states, and fewer modal workflows.

## Feasibility notes

Rendering every raw edge from a large social graph at once will produce a poor demo even if WebGL can technically draw it. The app should default to prepared demo subgraphs with thousands rather than hundreds of thousands of visible edges. The full raw datasets remain useful for generating samples, stress tests, and precomputed rankings.

GitHub Pages is feasible for v1 because the selected raw SNAP files are small when compressed, and the published app will use prepared JSON samples. Avoid committing files above GitHub's 100 MiB file limit. Keep Brightkite check-ins out of the published app until a dedicated map/geo view is needed.

## Dataset choices

- P1: SNAP `soc-Epinions1` for a dense social graph demo.
- P2: SNAP `email-Eu-core-temporal` for temporal investigation.
- P3: SNAP `Brightkite` only if geo/mobility becomes part of the demo.
