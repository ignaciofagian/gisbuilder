/**
 * Every MapLibre source, layer and sprite created for an operational layer is
 * namespaced with this prefix. It lets the viewer tell operational content
 * apart from basemap content (e.g. when switching basemaps).
 */
export const OPERATIONAL_PREFIX = 'op__';

export function operationalSourceId(layerId: string): string {
  return `${OPERATIONAL_PREFIX}${layerId}`;
}

export function operationalStyleLayerPrefix(layerId: string): string {
  return `${OPERATIONAL_PREFIX}${layerId}__`;
}

export function isOperationalId(id: string): boolean {
  return id.startsWith(OPERATIONAL_PREFIX);
}
