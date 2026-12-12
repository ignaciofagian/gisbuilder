/*
 * The sub-layer tree of an ArcGIS map service, as its metadata publishes it
 * (`layers[]` with `parentLayerId` and `subLayerIds`), and which of its
 * sub-layers are drawn. Like in ArcGIS, every node has its own visibility
 * and a leaf is drawn only when it and all its ancestors are visible.
 */

export interface SublayerInfo {
  id: number;
  name: string;
  /** Id of the group layer it belongs to, or `null` at the service root. */
  parentId: number | null;
  /** Ids of its children (group layers only), in service order. */
  childIds: readonly number[];
  defaultVisibility: boolean;
  /** Visible scale range, as 1:n denominators (0 or missing means no limit). */
  minScale?: number;
  maxScale?: number;
  /** `Feature Layer`, `Group Layer`, `Raster Layer`, `Table`... */
  type?: string;
  geometryType?: string;
}

/** The `layers` entry of a MapServer's metadata. */
export interface ServiceLayerEntry {
  id: number;
  name?: string;
  parentLayerId?: number;
  subLayerIds?: number[] | null;
  defaultVisibility?: boolean;
  minScale?: number;
  maxScale?: number;
  type?: string;
  geometryType?: string;
}

export function parseSublayerInfos(entries: readonly ServiceLayerEntry[] | undefined): SublayerInfo[] {
  return (entries ?? [])
    .filter((entry) => Number.isInteger(entry.id))
    .map((entry) => ({
      id: entry.id,
      name: entry.name ?? String(entry.id),
      parentId: entry.parentLayerId === undefined || entry.parentLayerId < 0 ? null : entry.parentLayerId,
      childIds: entry.subLayerIds ?? [],
      defaultVisibility: entry.defaultVisibility !== false,
      ...(entry.minScale ? { minScale: entry.minScale } : {}),
      ...(entry.maxScale ? { maxScale: entry.maxScale } : {}),
      ...(entry.type ? { type: entry.type } : {}),
      ...(entry.geometryType ? { geometryType: entry.geometryType } : {}),
    }));
}

function indexById(infos: readonly SublayerInfo[]): Map<number, SublayerInfo> {
  return new Map(infos.map((info) => [info.id, info]));
}

export function isGroupSublayer(info: SublayerInfo): boolean {
  return info.childIds.length > 0 || info.type === 'Group Layer';
}

/** Ids of a sub-layer's ancestors, nearest first. */
export function sublayerAncestorIds(infos: readonly SublayerInfo[], id: number): number[] {
  const byId = indexById(infos);
  const ancestors: number[] = [];
  let parent = byId.get(id)?.parentId ?? null;
  while (parent !== null && !ancestors.includes(parent)) {
    ancestors.push(parent);
    parent = byId.get(parent)?.parentId ?? null;
  }
  return ancestors;
}

/** Ids of every sub-layer below `id` (not included). */
export function sublayerDescendantIds(infos: readonly SublayerInfo[], id: number): number[] {
  const byId = indexById(infos);
  const result: number[] = [];
  const visit = (parentId: number): void => {
    for (const childId of byId.get(parentId)?.childIds ?? []) {
      if (result.includes(childId)) continue;
      result.push(childId);
      visit(childId);
    }
  };
  visit(id);
  return result;
}

/**
 * The visible sub-layers at start. Without configured ids, each sub-layer's
 * `defaultVisibility`. Configured ids (WebMap `visibleLayers`, which often
 * lists leaves only) are made drawable by turning their ancestors on; a
 * configured group with no configured descendant shows its default children.
 */
export function initialVisibleSublayers(
  infos: readonly SublayerInfo[],
  configured: readonly number[] | undefined,
): number[] {
  if (!configured) return infos.filter((info) => info.defaultVisibility).map((info) => info.id);
  const byId = indexById(infos);
  const visible = new Set<number>();
  for (const id of configured) {
    if (!byId.has(id)) continue;
    visible.add(id);
    for (const ancestor of sublayerAncestorIds(infos, id)) visible.add(ancestor);
  }
  for (const id of configured) {
    const info = byId.get(id);
    if (!info || !isGroupSublayer(info)) continue;
    const descendants = sublayerDescendantIds(infos, id);
    if (descendants.some((descendant) => configured.includes(descendant))) continue;
    for (const descendant of descendants) {
      if (byId.get(descendant)?.defaultVisibility) visible.add(descendant);
    }
  }
  return infos.filter((info) => visible.has(info.id)).map((info) => info.id);
}

/** The leaves to draw: visible leaves whose every ancestor is visible too. */
export function drawnSublayerIds(infos: readonly SublayerInfo[], visible: readonly number[]): number[] {
  const on = new Set(visible);
  return infos
    .filter((info) => !isGroupSublayer(info) && on.has(info.id))
    .filter((info) => sublayerAncestorIds(infos, info.id).every((ancestor) => on.has(ancestor)))
    .map((info) => info.id);
}

/** Leaves at or below a node (the node itself when it is a leaf). */
export function leafSublayerIds(infos: readonly SublayerInfo[], id: number): number[] {
  const byId = indexById(infos);
  const info = byId.get(id);
  if (!info) return [];
  if (!isGroupSublayer(info)) return [id];
  return sublayerDescendantIds(infos, id).filter((descendant) => {
    const candidate = byId.get(descendant);
    return candidate !== undefined && !isGroupSublayer(candidate);
  });
}

export interface SublayerNode {
  info: SublayerInfo;
  children: SublayerNode[];
}

/** The sub-layer tree in service order (top-most first, as ArcGIS lists them). */
export function buildSublayerTree(infos: readonly SublayerInfo[]): SublayerNode[] {
  const byId = indexById(infos);
  const build = (info: SublayerInfo, path: Set<number>): SublayerNode => ({
    info,
    children: info.childIds
      .filter((childId) => !path.has(childId))
      .flatMap((childId) => {
        const child = byId.get(childId);
        return child ? [build(child, new Set([...path, childId]))] : [];
      }),
  });
  return infos.filter((info) => info.parentId === null).map((info) => build(info, new Set([info.id])));
}

/** Sets a sub-layer's own visibility; turning one on turns its ancestors on, so it is drawn. */
export function toggleSublayer(
  infos: readonly SublayerInfo[],
  visible: readonly number[],
  id: number,
  on: boolean,
): number[] {
  const next = new Set(visible);
  if (on) {
    next.add(id);
    for (const ancestor of sublayerAncestorIds(infos, id)) next.add(ancestor);
  } else {
    next.delete(id);
  }
  return infos.filter((info) => next.has(info.id)).map((info) => info.id);
}

/** Sub-layer types that hold features (and can be listed or queried). */
export function isFeatureSublayer(info: SublayerInfo): boolean {
  if (isGroupSublayer(info)) return false;
  const type = info.type?.toLowerCase();
  return type === undefined || type === 'feature layer' || type === 'table';
}
