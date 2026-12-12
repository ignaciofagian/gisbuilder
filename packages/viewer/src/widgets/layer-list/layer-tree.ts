import type { Layer, LayerGroup } from '@ignaciofagian/gisbuilder-config';

export type LayerTreeNode =
  { kind: 'layer'; layer: Layer } | { kind: 'group'; group: LayerGroup; children: LayerTreeNode[] };

/**
 * Builds the table-of-contents tree, top-most layers first. Groups appear at
 * the position of their top-most layer.
 */
export function buildLayerTree(layers: readonly Layer[], groups: readonly LayerGroup[]): LayerTreeNode[] {
  const groupNodes = new Map<string, Extract<LayerTreeNode, { kind: 'group' }>>(
    groups.map((group) => [group.id, { kind: 'group', group, children: [] }]),
  );
  const roots: LayerTreeNode[] = [];
  const placed = new Set<string>();

  const placeGroup = (groupId: string): Extract<LayerTreeNode, { kind: 'group' }> | undefined => {
    const node = groupNodes.get(groupId);
    if (!node) return undefined;
    if (!placed.has(groupId)) {
      placed.add(groupId);
      const parent = node.group.parentId ? placeGroup(node.group.parentId) : undefined;
      (parent ? parent.children : roots).push(node);
    }
    return node;
  };

  for (const layer of [...layers].reverse()) {
    if (!layer.listed) continue;
    const group = layer.groupId ? placeGroup(layer.groupId) : undefined;
    (group ? group.children : roots).push({ kind: 'layer', layer });
  }
  return roots;
}

/** Ids of every layer below a node, used for group visibility toggles. */
export function layerIdsOf(node: LayerTreeNode): string[] {
  return node.kind === 'layer' ? [node.layer.id] : node.children.flatMap(layerIdsOf);
}
