# Product and UX notes

## Product intent

The prototype is intended for a GitHub Pages demo link, not a live guided presentation. It should be self-explanatory enough for a recipient to understand the main flows without spoken guidance.

Primary audiences:

- People familiar with Analyst's Notebook who expect entity/link charting, palettes, links, properties, analysis, and layouts.
- People evaluating whether a lightweight web version can support simple investigation demos.

## UX principles

- The chart surface should dominate the screen.
- The app should feel like an analyst workbench, not a marketing dashboard.
- Creation should happen by direct manipulation:
  - choose entity/link type;
  - click or drag on the chart;
  - edit labels/properties where the item is selected.
- Guidance should be visible but not verbose.
- Dense graph demos should prioritize zoom, focus, filtering, and subgraph extraction over showing every label.

## Analyst's Notebook cues to preserve

- Palette of entity/link types.
- Chart surface as primary workspace.
- Properties panel for selected item.
- Ribbon-style command grouping.
- Analysis functions such as Most Connected and Connecting Network.
- Layout controls for revealing structure.
- Presentation/export affordances.

## Important future decisions

- Entity icons should use free/simple icons, not proprietary i2 assets.
- Link creation should first use click source -> click target. Drag-to-link can be added only if it is reliable.
- The bottom guidance bar should be stateful and mode-aware.
- Editing should be disabled or constrained for large demo datasets and fully enabled for blank/local graphs.

