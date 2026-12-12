import type { AppConfigInput, LayerInput } from '@ignaciofagian/gisbuilder-config';
import { describe, expect, it } from 'vitest';
import { createBlankApp } from './templates';
import {
  addGroup,
  addLayer,
  buildTree,
  moveNode,
  nodeKey,
  removeGroup,
  removeLayer,
  shiftNode,
  type TreeNode,
} from './layer-ops';

const layer = (id: string, groupId?: string): LayerInput => ({
  id,
  title: id,
  source: { type: 'raster-tiles', tiles: [`https://example.com/${id}/{z}/{x}/{y}.png`] },
  ...(groupId ? { groupId } : {}),
});

/** The tree as nested keys, top-most first. */
const shape = (nodes: TreeNode[]): unknown[] =>
  nodes.map((node) => (node.kind === 'layer' ? node.id : { [node.id]: shape(node.children) }));

const tree = (document: AppConfigInput): unknown[] =>
  shape(buildTree(document.layers ?? [], document.layerGroups ?? []));

function sample(): AppConfigInput {
  return {
    ...createBlankApp(),
    // bottom to top
    layers: [
      layer('parcels', 'cadastre'),
      layer('roads', 'transport'),
      layer('rail', 'transport'),
      layer('labels'),
    ],
    layerGroups: [
      { id: 'cadastre', title: 'Cadastre' },
      { id: 'transport', title: 'Transport', parentId: 'base' },
      { id: 'base', title: 'Base' },
      { id: 'empty', title: 'Empty' },
    ],
  };
}

describe('layer tree', () => {
  it('builds the tree top-most first, with nested and empty groups', () => {
    expect(tree(sample())).toEqual([
      'labels',
      { base: [{ transport: ['rail', 'roads'] }] },
      { cadastre: ['parcels'] },
      { empty: [] },
    ]);
  });

  it('moves a layer into a group and keeps group layers together', () => {
    const next = moveNode(sample(), 'layer:labels', { parentId: 'cadastre', beforeKey: null });
    expect(tree(next)).toEqual([
      { base: [{ transport: ['rail', 'roads'] }] },
      { cadastre: ['parcels', 'labels'] },
      { empty: [] },
    ]);
    expect(next.layers!.map((item) => item.id)).toEqual(['labels', 'parcels', 'roads', 'rail']);
    expect(next.layers!.find((item) => item.id === 'labels')!.groupId).toBe('cadastre');
  });

  it('moves a whole group and refuses to nest a group in itself', () => {
    const document = sample();
    const next = moveNode(document, 'group:cadastre', { parentId: null, beforeKey: 'layer:labels' });
    expect(tree(next)[0]).toEqual({ cadastre: ['parcels'] });
    expect(moveNode(document, 'group:base', { parentId: 'transport', beforeKey: null })).toBe(document);
  });

  it('shifts nodes among siblings', () => {
    expect(tree(shiftNode(sample(), 'layer:roads', -1))[1]).toEqual({
      base: [{ transport: ['roads', 'rail'] }],
    });
    expect(tree(shiftNode(sample(), 'layer:labels', 1))[1]).toEqual('labels');
  });

  it('adds layers and groups at the top, with unique ids', () => {
    const [withGroup, groupId] = addGroup(sample(), 'Transport', 'base');
    expect(groupId).toBe('transport-2');
    const [withLayer, layerId] = addLayer(withGroup, layer('roads'), groupId);
    expect(layerId).toBe('roads-2');
    expect(tree(withLayer)[1]).toEqual({
      base: [{ 'transport-2': ['roads-2'] }, { transport: ['rail', 'roads'] }],
    });
    expect(nodeKey({ kind: 'layer', id: layerId })).toBe('layer:roads-2');
  });

  it('removes a group keeping or dropping its contents', () => {
    const kept = removeGroup(sample(), 'base', true);
    expect(tree(kept)).toEqual([
      'labels',
      { transport: ['rail', 'roads'] },
      { cadastre: ['parcels'] },
      { empty: [] },
    ]);
    const dropped = removeGroup(sample(), 'base', false);
    expect(tree(dropped)).toEqual(['labels', { cadastre: ['parcels'] }, { empty: [] }]);
  });

  it("drops removed layers from the widgets' layer lists", () => {
    const withWidgets = (document: AppConfigInput): AppConfigInput => ({
      ...document,
      widgets: [
        {
          id: 'swipe',
          type: 'swipe',
          placement: { type: 'panel', order: 0 },
          config: { layerIds: ['roads'] },
        },
        {
          id: 'table',
          type: 'attribute-table',
          placement: { type: 'panel', order: 1 },
          config: { layerIds: ['roads', 'labels'] },
        },
      ],
    });
    const configs = (document: AppConfigInput) => document.widgets?.map((widget) => widget.config);
    expect(configs(removeLayer(withWidgets(sample()), 'roads'))).toEqual([{}, { layerIds: ['labels'] }]);
    expect(configs(removeGroup(withWidgets(sample()), 'base', false))).toEqual([
      {},
      { layerIds: ['labels'] },
    ]);
    expect(configs(removeGroup(withWidgets(sample()), 'base', true))).toEqual([
      { layerIds: ['roads'] },
      { layerIds: ['roads', 'labels'] },
    ]);
  });
});
