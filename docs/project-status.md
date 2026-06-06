# AnaRelGraph project status

Last updated: 2026-06-06

## Current prototype state

AnaRelGraph is a static web prototype inspired by i2 Analyst's Notebook. It runs as a Vite/React/TypeScript SPA using Sigma.js for WebGL graph rendering and Graphology for graph data.

The app currently supports:

- SNAP demo datasets loaded from `public/datasets`.
- Guided demo cards for social graph, temporal graph, and blank chart workflows.
- Graph visualization with zoom, pan, selection, focus, layouts, filters, community legend, and visible item lists.
- Most Connected ranking with all/inbound/outbound modes.
- A simplified connecting-network feature between a departure and arrival node.
- Temporal filtering for email datasets using relative day ranges.
- Blank/local graph creation with nodes, links, labels, types, JSON properties, local import, local save, and visible subgraph export.
- Local/imported node dragging with in-memory position persistence before saving.
- GitHub Pages workflow in `.github/workflows/pages.yml`.

## Current verification

Recent checks performed:

- `npm run build` passes.
- `dist` is about 2.8 MB.
- `public/datasets` is about 2.5 MB.
- Browser verification covered:
  - social scenario loads Epinions Demo;
  - temporal scenario loads Email Temporal Demo with a period filter;
  - blank scenario starts at 0 nodes / 0 links and can create nodes/links.

## Important caveats

- The blank editor works, but creation is still too form-heavy. The next iteration should switch to palette + click-on-canvas direct manipulation.
- The UI is not yet close enough to Analyst's Notebook. It needs a stronger ribbon/palette/properties/chart-surface structure.
- The current property editor uses raw JSON and should become key/value rows.
- Edge editing exists, but the interaction should become more natural through source/target clicks or drag-to-link.
- No commit has been made yet.

## Next recommended implementation theme

Implement the plan in `docs/plan.md`, section `Next plan - Direct manipulation and Analyst's Notebook-like ergonomics`.

