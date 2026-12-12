/**
 * Affordances shown only in the builder preview: widgets are outlined on hover
 * (edit interaction) and the selected one stays outlined. Corner controls are
 * wrapped in `display: contents` elements, which have no box, so their
 * children get the outline instead.
 */
export const PREVIEW_STYLES = `
[data-preview-interaction='edit'] [data-widget-id] { cursor: pointer; }
[data-preview-interaction='edit'] [data-widget-id]:not(.contents):hover,
[data-preview-interaction='edit'] [data-widget-id].contents > :hover {
  outline: 2px dashed oklch(0.62 0.19 255);
  outline-offset: 2px;
}
[data-preview-highlight]:not(.contents),
[data-preview-highlight].contents > * {
  outline: 2px solid oklch(0.62 0.19 255) !important;
  outline-offset: 2px;
}
`;
