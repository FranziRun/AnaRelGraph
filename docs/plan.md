# AnaRelGraph prototype plan

## Summary

Build a static web prototype inspired by i2 Analyst's Notebook. The first deliverable is a minimal demo that loads prepared datasets and visualizes them cleanly. Then add search, graph exploration, centrality/community analysis, temporal filters, and demo polish.

Because the prototype can be shared as a GitHub Pages link without a live presenter, the UI should include guided demo scenarios and visible prompts that make the main flows self-explanatory.

## Chosen stack

- TypeScript, React, Vite for the web app.
- Sigma.js for WebGL graph rendering.
- Graphology for graph data structures and algorithms.
- Node.js scripts for dataset download, conversion, sampling, and precomputation.
- GitHub Pages as the target host for v1.

## Milestones

### P0b - Blank chart editor

- Create a blank local graph.
- Add nodes with labels, types, and JSON properties.
- Select nodes to define departure/arrival entities.
- Add links with labels, types, and JSON properties.
- Select and edit link metadata.
- Load a local graph JSON file.
- Save the current graph JSON locally.
- Use explicit zoom, fit, reset, and export controls from the toolbar.

Current progress:

- Blank workspace, local import, local save, node creation, link creation, node editing, and link editing are available.
- Edge labels are rendered on small/local graphs and disabled on larger dense datasets.
- Local/imported graph nodes can be dragged and their positions are preserved in the in-memory dataset before saving.
- Guided demo cards are available for social graph, temporal graph, and blank chart scenarios.

### P0 - Minimal visual demo

- Load prepared P1/P2 datasets from `public/datasets`.
- Render the graph with zoom, pan, selection, and readable colors.
- Show a minimal inspector for the selected node.
- Validate that the visual baseline is good enough before adding advanced features.

### P1 - Exploration

- Add search.
- Add 1-hop/2-hop neighborhood focus.
- Add community coloring.
- Add richer node/link properties.

Current progress:

- Label/id search is available.
- One-hop focus is available on node selection.
- Community filtering and grouped/circular layout controls are available.
- Most Connected can rank all, inbound, or outbound links.
- The right panel includes community legend and entity/link type counters when visible.
- Focus Chart can isolate the selected entity's 1-hop or 2-hop neighborhood.

### P2 - Analysis

- Add Most Connected ranking.
- Add centrality display.
- Add shortest path.
- Add connecting-network-style subgraph between selected entities.

Current progress:

- A first connecting-network action is available: select a departure and arrival entity, then compute the shortest visible path.
- The path is highlighted on the chart and listed in the side panel.
- The visible subgraph can be exported as JSON from the toolbar/chart action controls.

### P3 - Temporal

- Add email temporal dataset controls.
- Filter graph by time window.
- Show actor activity over time.

Current progress:

- Temporal datasets expose a period slider.
- The current implementation filters visible links by relative day range.
- A full Time Wheel or Activity View remains future work.

### P4 - Demo polish

- Add saved views/snapshots.
- Add PNG export.
- Prepare a guided demo scenario.

## Autonomy and testing

Move quickly and pragmatically. Make ordinary technical decisions without blocking the user. Test regularly after each milestone with build checks and browser verification. Ask for validation only at meaningful checkpoints, especially after P0.

## Next plan - Direct manipulation and Analyst's Notebook-like ergonomics

### Summary

Improve the prototype toward a more natural chart-authoring experience inspired by i2 Analyst's Notebook: palette-driven entities and links, direct mouse interaction on the chart surface, inline label editing, property editing without raw JSON, and a bottom guidance bar so a GitHub Pages visitor can understand the demo without a live presenter.

### UI direction

- Replace the current form-heavy editing flow with explicit modes: `Select`, `Add entity`, `Add link`, and `Edit label`.
- Add a compact Analyst's Notebook-like structure: ribbon-style top bar, left `Palette`, central chart surface, right `Properties`, and a bottom guidance/status bar.
- Make the palette more concrete with categories such as `People`, `Comms`, `Finance`, `Places`, and `Documents`.
- Add simple free icons for entity types such as person, phone, bank/account, location, document, vehicle, and organization.
- Style link types distinctly: call, transaction, associate, owns, message.

### Editing behavior

- Entity creation: choose an entity type in the palette, then click the chart surface to create it at the clicked position.
- Link creation: choose a link type, then click source node and target node to create a link; add drag source-to-target only if reliable with Sigma.
- Keep repeated creation mode active until `Esc` or `Select` is clicked.
- Double-click a node or link to edit its label quickly.
- Replace raw JSON property editing with key/value rows and an `Add property` action.
- Preserve drag-and-drop node positioning for local/imported graphs and save positions in exported JSON.

### Large graph usability

- Improve zoom macro/micro behavior: hide labels when zoomed out, show labels on focused/nearby items when zoomed in.
- Keep `Focus 1-hop`, `Focus 2-hop`, and `Restore` prominent.
- Add visible count summaries: visible nodes/links vs total nodes/links.
- Keep direct editing features active mainly for local/blank graphs; dense imported demo graphs remain analysis-first.

### Demo guidance

- Add a persistent bottom text bar that explains the current mode and next action:
  - “Choose an entity type, then click the chart.”
  - “Click the source entity, then the target entity.”
  - “Double-click an item to edit its label.”
  - “Drag a local node to reposition it.”
- Make the guided demo cards set the current mode and guidance text, not only the dataset.
- Ensure the first-time GitHub Pages experience is self-explanatory.

### Test scenarios

- Page blanche: select `Person`, click canvas, create a node.
- Page blanche: select `Phone`, click canvas, create a second node.
- Page blanche: select `Call`, click source then target, create a labeled link.
- Double-click node/link, edit label, verify the chart updates.
- Add key/value properties, save JSON, verify properties and positions are present.
- Dense graph: zoom out/in, verify labels and focus actions remain usable.
- Build and browser verification must pass before commit.
