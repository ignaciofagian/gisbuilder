import { httpFetch } from '@/core/auth/network';
import type { EditLayer, Layer } from '@ignaciofagian/gisbuilder-config';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { MapGeoJSONFeature } from 'maplibre-gl';
import type { LayerManager } from '@/core/layers/layer-manager';
import { arcgisPost, getFeatureLayerInfo, queryFeaturesAsGeoJson } from '@/lib/arcgis-rest';
import { toFeatureCollection } from '@/lib/geojson';
import { trimTrailingSlash } from '@/lib/url';
import {
  buildApplyEditsParams,
  checkApplyEditsResponse,
  serviceEditCapabilities,
  toEsriGeometry,
  type ApplyEditsResponse,
  type EditBatch,
} from './esri';
import { EditError } from './errors';
import { fieldsFromEsri, fieldsFromFeatures, selectFields, type EditField } from './fields';
import type { AttributeValues } from './form-schema';
import {
  ensureFeatureIds,
  findFeature,
  nextFeatureId,
  removeFeature,
  upsertFeature,
  type FeatureKey,
} from './geojson-edits';
import { esriTemplates, geoJsonTemplates, modeOfEsriGeometry, type FeatureTemplate } from './templates';

/** Why a layer cannot be edited. */
export type ReadOnlyReason = 'disabled' | 'mapService' | 'serviceDenied';

export interface EditPermissions {
  create: boolean;
  update: boolean;
  delete: boolean;
}

export interface FeatureChange {
  /** Missing for new features. */
  key?: FeatureKey;
  geometry: Geometry;
  attributes: AttributeValues;
}

/** Everything the edit widget needs to edit one layer, whatever its source. */
export interface EditTarget {
  layer: Layer;
  fields: EditField[];
  templates: FeatureTemplate[];
  permissions: EditPermissions;
  /** Why nothing can be edited, when that is the case (translated as `readOnly.<reason>`). */
  readOnlyReason?: ReadOnlyReason;
  /** Edits are kept in the browser (GeoJSON) rather than saved to a service. */
  inMemory: boolean;
  keyOf: (rendered: MapGeoJSONFeature) => FeatureKey | undefined;
  load: (key: FeatureKey) => Promise<Feature>;
  /** Saves a new or changed feature and returns its key. */
  save: (change: FeatureChange) => Promise<FeatureKey>;
  remove: (key: FeatureKey) => Promise<void>;
  /** Current data of in-memory layers, for exporting. */
  exportData?: () => FeatureCollection;
}

function permissionsFor(config: EditLayer | undefined, service: EditPermissions): EditPermissions {
  return {
    create: service.create && (config?.allowCreate ?? true),
    update: service.update && (config?.allowUpdate ?? true),
    delete: service.delete && (config?.allowDelete ?? true),
  };
}

function isEditable(permissions: EditPermissions): boolean {
  return permissions.create || permissions.update || permissions.delete;
}

interface TargetContext {
  layers: LayerManager;
  /** The latest config of the layer (it changes after in-memory edits). */
  currentLayer: () => Layer | undefined;
  config: EditLayer | undefined;
  signal: AbortSignal;
}

async function createGeoJsonTarget(layer: Layer, context: TargetContext): Promise<EditTarget> {
  if (layer.source.type !== 'geojson') throw new Error('Not a GeoJSON layer');
  let data: unknown = layer.source.data;
  if (typeof data === 'string') {
    const response = await httpFetch(data, { signal: context.signal });
    if (!response.ok) {
      throw new EditError('layerDataHttp', `Could not load the layer data (HTTP ${response.status})`, {
        status: response.status,
      });
    }
    data = await response.json();
  }
  // Editing keeps the data in memory, with ids MapLibre reports back on click.
  const loaded = toFeatureCollection(data);
  const prepared = ensureFeatureIds(loaded);
  if (prepared !== loaded || typeof layer.source.data === 'string')
    context.layers.setGeoJsonData(layer.id, prepared);

  const current = (): FeatureCollection => {
    const source = context.currentLayer()?.source;
    return source?.type === 'geojson' && typeof source.data === 'object'
      ? toFeatureCollection(source.data)
      : prepared;
  };
  const permissions = permissionsFor(context.config, { create: true, update: true, delete: true });

  return {
    layer,
    fields: selectFields(fieldsFromFeatures(prepared.features), context.config?.fields),
    templates: geoJsonTemplates(layer, prepared.features),
    permissions,
    ...(isEditable(permissions) ? {} : { readOnlyReason: 'disabled' as const }),
    inMemory: true,
    keyOf: (rendered) => (typeof rendered.id === 'number' ? rendered.id : undefined),
    load: (key) => {
      const feature = findFeature(current(), key);
      return feature
        ? Promise.resolve(feature)
        : Promise.reject(new EditError('featureGone', 'The feature no longer exists'));
    },
    save: (change) => {
      const collection = current();
      const key = change.key ?? nextFeatureId(collection);
      const previous = change.key === undefined ? undefined : findFeature(collection, change.key);
      const feature: Feature = {
        type: 'Feature',
        id: key,
        geometry: change.geometry,
        properties: { ...previous?.properties, ...change.attributes },
      };
      context.layers.setGeoJsonData(layer.id, upsertFeature(collection, feature));
      return Promise.resolve(key);
    },
    remove: (key) => {
      context.layers.setGeoJsonData(layer.id, removeFeature(current(), key));
      return Promise.resolve();
    },
    exportData: current,
  };
}

async function createArcGisTarget(layer: Layer, context: TargetContext): Promise<EditTarget> {
  if (layer.source.type !== 'arcgis-feature') throw new Error('Not an ArcGIS feature layer');
  const url = trimTrailingSlash(layer.source.url);
  const info = await getFeatureLayerInfo(url, context.signal);
  const objectIdField =
    info.objectIdField ?? info.fields?.find((field) => field.type === 'esriFieldTypeOID')?.name ?? 'OBJECTID';
  const mode = modeOfEsriGeometry(info.geometryType);
  const permissions = permissionsFor(context.config, serviceEditCapabilities(info.capabilities));
  if (!mode) permissions.create = false;

  let readOnlyReason: ReadOnlyReason | undefined;
  if (!isEditable(permissions)) {
    readOnlyReason = /\/MapServer\/\d+$/i.test(url) ? 'mapService' : 'serviceDenied';
  }

  const applyEdits = async (batch: EditBatch): Promise<number[]> => {
    const response = await arcgisPost<ApplyEditsResponse>(`${url}/applyEdits`, buildApplyEditsParams(batch));
    const { addedIds } = checkApplyEditsResponse(response);
    context.layers.refreshLayer(layer.id);
    return addedIds;
  };
  const editableNames = new Set(fieldsFromEsri(info.fields ?? [], objectIdField).map((field) => field.name));
  const writableAttributes = (attributes: AttributeValues): Record<string, unknown> =>
    Object.fromEntries(Object.entries(attributes).filter(([name]) => editableNames.has(name)));

  return {
    layer,
    fields: selectFields(fieldsFromEsri(info.fields ?? [], objectIdField), context.config?.fields),
    templates: mode ? esriTemplates(mode, info.drawingInfo?.renderer, layer.title) : [],
    permissions,
    ...(readOnlyReason ? { readOnlyReason } : {}),
    inMemory: false,
    keyOf: (rendered) => {
      const value = rendered.properties[objectIdField];
      return typeof value === 'number' ? value : undefined;
    },
    load: async (key) => {
      const { collection } = await queryFeaturesAsGeoJson(url, {
        where: `${objectIdField}=${Number(key)}`,
        outFields: ['*'],
        maxFeatures: 1,
      });
      const feature = collection.features[0];
      if (!feature) throw new EditError('featureGone', 'The feature no longer exists');
      return feature;
    },
    save: async (change) => {
      const feature = {
        geometry: toEsriGeometry(change.geometry),
        attributes: writableAttributes(change.attributes),
      };
      if (change.key === undefined) {
        const [added] = await applyEdits({ adds: [feature] });
        if (added === undefined)
          throw new EditError('noNewFeatureId', 'The server did not return the new feature id');
        return added;
      }
      await applyEdits({
        updates: [{ ...feature, attributes: { ...feature.attributes, [objectIdField]: change.key } }],
      });
      return change.key;
    },
    remove: async (key) => {
      await applyEdits({ deletes: [Number(key)] });
    },
  };
}

/** Prepares a layer for editing: field metadata, templates and permissions. */
export function createEditTarget(layer: Layer, context: TargetContext): Promise<EditTarget> {
  switch (layer.source.type) {
    case 'geojson':
      return createGeoJsonTarget(layer, context);
    case 'arcgis-feature':
      return createArcGisTarget(layer, context);
    default:
      return Promise.reject(
        new EditError('unsupportedSource', `Layers with a "${layer.source.type}" source cannot be edited`, {
          type: layer.source.type,
        }),
      );
  }
}

export const EDITABLE_SOURCE_TYPES: readonly string[] = ['geojson', 'arcgis-feature'];
