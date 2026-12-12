import type {
  AppConfigInput,
  BasemapInput,
  InitialView,
  LayerGroupInput,
  LayerInput,
  WebMapReference,
} from '@ignaciofagian/gisbuilder-config';
import { convert } from './converter';
import { uniqueId, withoutLayerReferences } from './layer-ops';

/** The map part of a converted web map. */
export interface WebMapImport {
  webMap?: WebMapReference;
  title: string;
  layers: LayerInput[];
  layerGroups: LayerGroupInput[];
  basemaps: BasemapInput[];
  activeBasemapId: string;
  initialView: InitialView;
  /** What could not be converted exactly. */
  notes: string[];
}

export interface ImportOptions {
  /** `replace`: the web map's layers replace the current ones. `add`: they go in a new group on top. */
  mode: 'replace' | 'add';
  /** Also take the web map's basemap(s) and starting view. */
  useBasemapAndView: boolean;
}

/** Re-ids imported layers and groups that clash with the document's, fixing the references between them. */
function withUniqueIds(
  document: AppConfigInput,
  imported: WebMapImport,
): { layers: LayerInput[]; layerGroups: LayerGroupInput[] } {
  const taken = new Set([
    ...(document.layers ?? []).map((layer) => layer.id),
    ...(document.layerGroups ?? []).map((group) => group.id),
  ]);
  const rename = new Map<string, string>();
  const claim = (id: string): string => {
    const next = taken.has(id) ? uniqueId(taken, id) : id;
    taken.add(next);
    rename.set(id, next);
    return next;
  };
  const layerGroups = imported.layerGroups.map((group) => ({ ...group, id: claim(group.id) }));
  const layers = imported.layers.map((layer) => ({ ...layer, id: claim(layer.id) }));
  const ref = (id: string | undefined): string | undefined =>
    id === undefined ? undefined : (rename.get(id) ?? id);
  return {
    layerGroups: layerGroups.map((group) =>
      group.parentId ? { ...group, parentId: ref(group.parentId)! } : group,
    ),
    layers: layers.map((layer) => (layer.groupId ? { ...layer, groupId: ref(layer.groupId)! } : layer)),
  };
}

export function applyWebMapImport(
  document: AppConfigInput,
  imported: WebMapImport,
  options: ImportOptions,
): AppConfigInput {
  let map: AppConfigInput['map'] = { ...document.map };
  if (imported.webMap) map.webMap = imported.webMap;
  if (options.useBasemapAndView) {
    map = {
      ...map,
      basemaps: imported.basemaps,
      activeBasemapId: imported.activeBasemapId,
      initialView: imported.initialView,
    };
  }

  if (options.mode === 'replace') {
    const kept = new Set(imported.layers.map((layer) => layer.id));
    const removed = new Set((document.layers ?? []).map((layer) => layer.id).filter((id) => !kept.has(id)));
    return withoutLayerReferences(
      { ...document, map, layers: imported.layers, layerGroups: imported.layerGroups },
      removed,
    );
  }

  const renamed = withUniqueIds(document, imported);
  const groupId = uniqueId(
    [
      ...(document.layerGroups ?? []).map((group) => group.id),
      ...renamed.layerGroups.map((group) => group.id),
      ...(document.layers ?? []).map((layer) => layer.id),
      ...renamed.layers.map((layer) => layer.id),
    ],
    imported.title,
  );
  const wrapper: LayerGroupInput = { id: groupId, title: imported.title };
  return {
    ...document,
    map,
    // Drawn above the current layers, all inside one new group.
    layers: [
      ...(document.layers ?? []),
      ...renamed.layers.map((layer) => (layer.groupId ? layer : { ...layer, groupId })),
    ],
    layerGroups: [
      wrapper,
      ...renamed.layerGroups.map((group) => (group.parentId ? group : { ...group, parentId: groupId })),
      ...(document.layerGroups ?? []),
    ],
  };
}

export function unlinkWebMap(document: AppConfigInput): AppConfigInput {
  const { webMap: _removed, ...map } = document.map;
  return { ...document, map };
}

/** Converts a web map (or the web map of a Web AppBuilder app) and keeps what concerns the map. */
export async function fetchWebMap(input: string, portalUrl?: string): Promise<WebMapImport> {
  const { config, issues } = await convert(input, portalUrl);
  return {
    ...(config.map.webMap ? { webMap: config.map.webMap } : {}),
    title: config.map.webMap?.title ?? config.app.title,
    layers: config.layers,
    layerGroups: config.layerGroups,
    basemaps: config.map.basemaps,
    activeBasemapId: config.map.activeBasemapId,
    initialView: config.map.initialView,
    // Only what concerns the map; widget and app notes are for whole app imports.
    notes: issues
      .filter((issue) => issue.level !== 'info' && issue.scope !== 'widget' && issue.scope !== 'app')
      .map((issue) => `${issue.subject}: ${issue.message}`),
  };
}
