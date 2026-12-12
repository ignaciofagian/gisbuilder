// Minimal typings for the parts of `shpjs` (v6) used by the add-data widget.
// The package ships no TypeScript declarations of its own.
declare module 'shpjs' {
  import type { FeatureCollection } from 'geojson';

  type ShapefileCollection = FeatureCollection & { fileName?: string };

  /** Parses a zipped shapefile (reprojected to WGS84 using its `.prj`). One collection per `.shp` in the archive. */
  export function parseZip(
    buffer: ArrayBuffer | Uint8Array,
    whiteList?: readonly string[],
  ): Promise<ShapefileCollection | ShapefileCollection[]>;
}
