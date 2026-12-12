import type { AppConfigInput, LayerGroupInput, LayerInput } from '@ignaciofagian/gisbuilder-config';

/**
 * Pure, immutable operations on the document's layers and layer groups.
 *
 * `layers` is drawn bottom to top; the tree shows it the other way round
 * (top-most first, like a table of contents). Groups have no position of their
 * own in `app.json`: the viewer shows a group where its top-most layer is. So
 * every reorder here rewrites `layers` so that each group's layers stay
 * together, in the order the tree shows. Empty groups go last in their parent.
 */
export type TreeNode =
  | { kind: 'layer'; id: string; layer: LayerInput }
  | { kind: 'group'; id: string; group: LayerGroupInput; children: TreeNode[] };

export type GroupNode = Extract<TreeNode, { kind: 'group' }>;

/** Where a dragged node lands: inside a group (or at the root) before a sibling, or last. */
export interface DropTarget {
  parentId: string | null;
  beforeKey: string | null;
}

export const nodeKey = (node: Pick<TreeNode, 'kind' | 'id'>): string => `${node.kind}:${node.id}`;

/** The layer tree, top-most first; unlisted layers included. */
export function buildTree(layers: readonly LayerInput[], groups: readonly LayerGroupInput[]): TreeNode[] {
  const byId = new Map<string, GroupNode>(
    groups.map((group) => [group.id, { kind: 'group', id: group.id, group, children: [] }]),
  );
  const roots: TreeNode[] = [];
  const placed = new Set<string>();

  const groupIndex = new Map(groups.map((group, index) => [group.id, index]));
  // Groups with layers sit where their top-most layer is. Empty groups have no
  // such position: they go before the first sibling group listed after them.
  let placingEmpty = false;

  const place = (groupId: string, trail = new Set<string>()): GroupNode | undefined => {
    const node = byId.get(groupId);
    if (!node || trail.has(groupId)) return undefined; // unknown or circular parent
    if (!placed.has(groupId)) {
      placed.add(groupId);
      const parent = node.group.parentId
        ? place(node.group.parentId, new Set(trail).add(groupId))
        : undefined;
      const siblings = parent ? parent.children : roots;
      const own = groupIndex.get(groupId)!;
      const before = placingEmpty
        ? siblings.findIndex((sibling) => sibling.kind === 'group' && groupIndex.get(sibling.id)! > own)
        : -1;
      siblings.splice(before < 0 ? siblings.length : before, 0, node);
    }
    return node;
  };

  for (const layer of [...layers].reverse()) {
    const group = layer.groupId ? place(layer.groupId) : undefined;
    (group ? group.children : roots).push({ kind: 'layer', id: layer.id, layer });
  }
  placingEmpty = true;
  groups.forEach((group) => place(group.id));
  return roots;
}

function flattenLayerIds(nodes: readonly TreeNode[]): string[] {
  return nodes.flatMap((node) => (node.kind === 'layer' ? [node.id] : flattenLayerIds(node.children)));
}

function flattenGroupIds(nodes: readonly TreeNode[]): string[] {
  return nodes.flatMap((node) => (node.kind === 'group' ? [node.id, ...flattenGroupIds(node.children)] : []));
}

export function findNode(nodes: readonly TreeNode[], key: string): TreeNode | undefined {
  for (const node of nodes) {
    if (nodeKey(node) === key) return node;
    if (node.kind === 'group') {
      const found = findNode(node.children, key);
      if (found) return found;
    }
  }
  return undefined;
}

/** Ids of the group and every group below it. */
export function groupAndDescendants(groups: readonly LayerGroupInput[], groupId: string): Set<string> {
  const result = new Set([groupId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const group of groups) {
      if (group.parentId && result.has(group.parentId) && !result.has(group.id)) {
        result.add(group.id);
        grew = true;
      }
    }
  }
  return result;
}

/** Whether a node can be dropped inside `parentId` (a group cannot go inside itself). */
export function canDrop(document: AppConfigInput, key: string, parentId: string | null): boolean {
  if (parentId === null || !key.startsWith('group:')) return true;
  return !groupAndDescendants(document.layerGroups ?? [], key.slice('group:'.length)).has(parentId);
}

/** Writes a tree back into `layers` (bottom to top) and `layerGroups` (tree order). */
function applyTree(document: AppConfigInput, tree: TreeNode[]): AppConfigInput {
  const layersById = new Map((document.layers ?? []).map((layer) => [layer.id, layer]));
  const groupsById = new Map((document.layerGroups ?? []).map((group) => [group.id, group]));
  const parents = new Map<string, string | undefined>();
  const walk = (nodes: TreeNode[], parentId: string | undefined): void =>
    nodes.forEach((node) => {
      parents.set(nodeKey(node), parentId);
      if (node.kind === 'group') walk(node.children, node.id);
    });
  walk(tree, undefined);

  const withParent = <T extends object>(
    item: T,
    field: 'groupId' | 'parentId',
    parentId: string | undefined,
  ): T => {
    const { [field]: _old, ...rest } = item as T & Record<string, unknown>;
    return (parentId ? { ...rest, [field]: parentId } : rest) as T;
  };

  return {
    ...document,
    layers: flattenLayerIds(tree)
      .reverse()
      .map((id) => withParent(layersById.get(id)!, 'groupId', parents.get(`layer:${id}`))),
    layerGroups: flattenGroupIds(tree).map((id) =>
      withParent(groupsById.get(id)!, 'parentId', parents.get(`group:${id}`)),
    ),
  };
}

function detach(nodes: TreeNode[], key: string): TreeNode | undefined {
  const index = nodes.findIndex((node) => nodeKey(node) === key);
  if (index >= 0) return nodes.splice(index, 1)[0];
  for (const node of nodes) {
    if (node.kind === 'group') {
      const found = detach(node.children, key);
      if (found) return found;
    }
  }
  return undefined;
}

/** Moves a layer or a group (with everything inside it) to a new place in the tree. */
export function moveNode(document: AppConfigInput, key: string, target: DropTarget): AppConfigInput {
  if (key === target.beforeKey || !canDrop(document, key, target.parentId)) return document;
  const tree = buildTree(document.layers ?? [], document.layerGroups ?? []);
  const node = detach(tree, key);
  if (!node) return document;
  const parent = target.parentId === null ? undefined : findNode(tree, `group:${target.parentId}`);
  if (target.parentId !== null && parent?.kind !== 'group') return document;
  const siblings = parent?.kind === 'group' ? parent.children : tree;
  const index =
    target.beforeKey === null ? -1 : siblings.findIndex((sibling) => nodeKey(sibling) === target.beforeKey);
  siblings.splice(index < 0 ? siblings.length : index, 0, node);
  return applyTree(document, tree);
}

/** Moves a node one step up or down among its siblings (keyboard and menu alternative to dragging). */
export function shiftNode(document: AppConfigInput, key: string, direction: -1 | 1): AppConfigInput {
  const tree = buildTree(document.layers ?? [], document.layerGroups ?? []);
  const parentId = parentOf(document, key);
  const siblings = parentId === null ? tree : (findNode(tree, `group:${parentId}`) as GroupNode).children;
  const index = siblings.findIndex((sibling) => nodeKey(sibling) === key);
  const next = index + direction;
  if (index < 0 || next < 0 || next >= siblings.length) return document;
  const beforeKey =
    direction === -1 ? nodeKey(siblings[next]!) : siblings[next + 1] ? nodeKey(siblings[next + 1]!) : null;
  return moveNode(document, key, { parentId, beforeKey });
}

export function parentOf(document: AppConfigInput, key: string): string | null {
  const [kind, ...rest] = key.split(':');
  const id = rest.join(':');
  if (kind === 'layer') return (document.layers ?? []).find((layer) => layer.id === id)?.groupId ?? null;
  return (document.layerGroups ?? []).find((group) => group.id === id)?.parentId ?? null;
}

export function uniqueId(taken: Iterable<string>, title: string): string {
  const base =
    title
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'item';
  const used = new Set(taken);
  if (!used.has(base)) return base;
  let index = 2;
  while (used.has(`${base}-${index}`)) index++;
  return `${base}-${index}`;
}

const allIds = (document: AppConfigInput): string[] => [
  ...(document.layers ?? []).map((layer) => layer.id),
  ...(document.layerGroups ?? []).map((group) => group.id),
];

/** Adds a group at the top of `parentId` (or of the map). Returns the new group id too. */
export function addGroup(
  document: AppConfigInput,
  title: string,
  parentId: string | null = null,
): [AppConfigInput, string] {
  const id = uniqueId(allIds(document), title);
  const group: LayerGroupInput = parentId ? { id, title, parentId } : { id, title };
  const next = { ...document, layerGroups: [...(document.layerGroups ?? []), group] };
  const tree = buildTree(next.layers ?? [], next.layerGroups);
  const node = detach(tree, `group:${id}`)!;
  const siblings = parentId
    ? ((findNode(tree, `group:${parentId}`) as GroupNode | undefined)?.children ?? tree)
    : tree;
  siblings.unshift(node);
  return [applyTree(next, tree), id];
}

/** Adds a layer at the top of the map, or of a group. The id is made unique from the given one. */
export function addLayer(
  document: AppConfigInput,
  layer: LayerInput,
  parentId: string | null = null,
): [AppConfigInput, string] {
  const id = uniqueId(allIds(document), layer.id || layer.title);
  const { groupId: _ignored, ...rest } = layer;
  const next = { ...document, layers: [...(document.layers ?? []), { ...rest, id }] };
  const tree = buildTree(next.layers, next.layerGroups ?? []);
  const node = detach(tree, `layer:${id}`)!;
  const siblings = parentId
    ? ((findNode(tree, `group:${parentId}`) as GroupNode | undefined)?.children ?? tree)
    : tree;
  siblings.unshift(node);
  return [applyTree(next, tree), id];
}

export function updateLayer(
  document: AppConfigInput,
  id: string,
  change: Partial<LayerInput>,
): AppConfigInput {
  return {
    ...document,
    layers: (document.layers ?? []).map((layer) =>
      layer.id === id ? ({ ...layer, ...change } as LayerInput) : layer,
    ),
  };
}

export function updateGroup(
  document: AppConfigInput,
  id: string,
  change: Partial<LayerGroupInput>,
): AppConfigInput {
  return {
    ...document,
    layerGroups: (document.layerGroups ?? []).map((group) =>
      group.id === id ? { ...group, ...change } : group,
    ),
  };
}

export function removeLayer(document: AppConfigInput, id: string): AppConfigInput {
  return withoutLayerReferences(
    { ...document, layers: (document.layers ?? []).filter((layer) => layer.id !== id) },
    new Set([id]),
  );
}

/**
 * Drops removed layers from the widgets' `layerIds` lists, so a widget does not
 * end up limited to layers that are gone (or to a new layer that reuses the id).
 * A list left empty is removed: the widget then uses every layer.
 */
export function withoutLayerReferences(
  document: AppConfigInput,
  removed: ReadonlySet<string>,
): AppConfigInput {
  if (removed.size === 0 || !document.widgets) return document;
  return {
    ...document,
    widgets: document.widgets.map((widget) => {
      const config = widget.config as { layerIds?: unknown } | undefined;
      if (!config || !Array.isArray(config.layerIds)) return widget;
      const layerIds = (config.layerIds as unknown[]).filter(
        (id) => typeof id !== 'string' || !removed.has(id),
      );
      if (layerIds.length === config.layerIds.length) return widget;
      const { layerIds: _removed, ...rest } = config;
      return { ...widget, config: layerIds.length > 0 ? { ...rest, layerIds } : rest };
    }),
  };
}

/**
 * Removes a group. `keepContents` moves what was inside to the group's parent;
 * otherwise its layers and sub-groups are removed with it.
 */
export function removeGroup(document: AppConfigInput, id: string, keepContents: boolean): AppConfigInput {
  const groups = document.layerGroups ?? [];
  const parentId = groups.find((group) => group.id === id)?.parentId;
  if (keepContents) {
    const tree = buildTree(document.layers ?? [], groups);
    const node = findNode(tree, `group:${id}`) as GroupNode | undefined;
    if (!node) return document;
    const siblings = parentId ? (findNode(tree, `group:${parentId}`) as GroupNode).children : tree;
    siblings.splice(siblings.indexOf(node), 1, ...node.children);
    const next = applyTree(document, tree);
    return { ...next, layerGroups: next.layerGroups!.filter((group) => group.id !== id) };
  }
  const removed = groupAndDescendants(groups, id);
  const layers = document.layers ?? [];
  const kept = layers.filter((layer) => !layer.groupId || !removed.has(layer.groupId));
  const removedLayers = new Set(layers.filter((layer) => !kept.includes(layer)).map((layer) => layer.id));
  return withoutLayerReferences(
    { ...document, layers: kept, layerGroups: groups.filter((group) => !removed.has(group.id)) },
    removedLayers,
  );
}

/** Number of layers inside a group, sub-groups included. */
export function countLayers(node: TreeNode): number {
  return node.kind === 'layer' ? 1 : node.children.reduce((sum, child) => sum + countLayers(child), 0);
}

/** Group options for selects: every group with its depth, in tree order. */
export function groupOptions(document: AppConfigInput): { id: string; title: string; depth: number }[] {
  const result: { id: string; title: string; depth: number }[] = [];
  const walk = (nodes: TreeNode[], depth: number): void =>
    nodes.forEach((node) => {
      if (node.kind !== 'group') return;
      result.push({ id: node.id, title: node.group.title, depth });
      walk(node.children, depth + 1);
    });
  walk(buildTree(document.layers ?? [], document.layerGroups ?? []), 0);
  return result;
}
