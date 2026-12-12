/*
 * ArcGIS scale ranges (`minScale`, `maxScale`, as 1:n denominators) and
 * MapLibre zoom levels. ArcGIS computes the scale of a Web Mercator view at
 * 96 dpi without a latitude correction; MapLibre's zoom 0 shows the world in
 * one 512 px tile, which is ArcGIS level 1 (1:295,828,763.8).
 */
const SCALE_AT_ZOOM_0 = 295_828_763.795_777_5;

export function zoomToScale(zoom: number): number {
  return SCALE_AT_ZOOM_0 / 2 ** zoom;
}

export function scaleToZoom(scale: number): number {
  return Math.log2(SCALE_AT_ZOOM_0 / scale);
}

/** MapLibre zoom range of an ArcGIS scale range (0 means "no limit" in ArcGIS). */
export function scaleRangeToZoomRange(
  minScale: number | undefined,
  maxScale: number | undefined,
): { minZoom?: number; maxZoom?: number } {
  return {
    ...(minScale && minScale > 0 ? { minZoom: Math.max(scaleToZoom(minScale), 0) } : {}),
    ...(maxScale && maxScale > 0 ? { maxZoom: Math.min(scaleToZoom(maxScale), 24) } : {}),
  };
}

/** Whether a scale range includes the map scale at `zoom`. */
export function isInScaleRange(
  zoom: number,
  range: { minScale?: number | undefined; maxScale?: number | undefined },
): boolean {
  const scale = zoomToScale(zoom);
  if (range.minScale && range.minScale > 0 && scale > range.minScale) return false;
  if (range.maxScale && range.maxScale > 0 && scale < range.maxScale) return false;
  return true;
}

/** Whether a config zoom range includes `zoom` (MapLibre semantics: `maxZoom` is exclusive). */
export function isInZoomRange(
  zoom: number,
  range: { minZoom?: number | undefined; maxZoom?: number | undefined },
): boolean {
  return (
    (range.minZoom === undefined || zoom >= range.minZoom) &&
    (range.maxZoom === undefined || zoom < range.maxZoom)
  );
}
