import { arcgisToGeoJSON, geojsonToArcGIS } from '@terraformer/arcgis';
import type { Geometry } from 'geojson';
import { EditError } from './errors';

/** Esri JSON geometry (point, multipoint, polyline or polygon) with its spatial reference. */
export type EsriGeometry = ReturnType<typeof geojsonToArcGIS>;

export interface EsriFeature {
  geometry?: EsriGeometry;
  attributes: Record<string, unknown>;
}

/**
 * Converts a GeoJSON geometry to Esri JSON in WGS84 (wkid 4326). ArcGIS
 * servers reproject it to the layer's spatial reference on write.
 * Conversion (ring orientation, multi-part handling) is done by Esri's own
 * `@terraformer/arcgis`.
 */
export function toEsriGeometry(geometry: Geometry): EsriGeometry {
  const esri = geojsonToArcGIS(geometry);
  return { ...esri, spatialReference: { wkid: 4326 } };
}

export function fromEsriGeometry(geometry: EsriGeometry): Geometry {
  return arcgisToGeoJSON(geometry) as Geometry;
}

export interface EditBatch {
  adds?: readonly EsriFeature[];
  updates?: readonly EsriFeature[];
  deletes?: readonly number[];
}

/** Form parameters of an ArcGIS `applyEdits` request. All edits succeed or none (`rollbackOnFailure`). */
export function buildApplyEditsParams(batch: EditBatch): Record<string, string> {
  const params: Record<string, string> = { rollbackOnFailure: 'true' };
  if (batch.adds?.length) params.adds = JSON.stringify(batch.adds);
  if (batch.updates?.length) params.updates = JSON.stringify(batch.updates);
  if (batch.deletes?.length) params.deletes = batch.deletes.join(',');
  return params;
}

interface EditResult {
  objectId?: number;
  success: boolean;
  error?: { code?: number; description?: string } | null;
}

export interface ApplyEditsResponse {
  addResults?: EditResult[];
  updateResults?: EditResult[];
  deleteResults?: EditResult[];
}

/** Throws with the server's explanation when any edit failed; returns the ids of added features. */
export function checkApplyEditsResponse(response: ApplyEditsResponse): { addedIds: number[] } {
  const results = [
    ...(response.addResults ?? []),
    ...(response.updateResults ?? []),
    ...(response.deleteResults ?? []),
  ];
  const failed = results.find((result) => !result.success);
  if (failed) {
    const description = failed.error?.description;
    if (description) throw new Error(description);
    const code = failed.error?.code ?? 'unknown';
    throw new EditError('editRejected', `The server rejected the edit (code ${code})`, { code });
  }
  return {
    addedIds: (response.addResults ?? []).flatMap((result) =>
      result.objectId === undefined ? [] : [result.objectId],
    ),
  };
}

/** Editing operations a feature layer allows, from its `capabilities` string. */
export function serviceEditCapabilities(capabilities: string | undefined): {
  create: boolean;
  update: boolean;
  delete: boolean;
} {
  const values = new Set((capabilities ?? '').split(',').map((value) => value.trim().toLowerCase()));
  const editing = values.has('editing');
  return {
    create: values.has('create') || (editing && !values.has('update') && !values.has('delete')),
    update: values.has('update') || (editing && !values.has('create') && !values.has('delete')),
    delete: values.has('delete') || (editing && !values.has('create') && !values.has('update')),
  };
}
