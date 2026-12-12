import { describe, expect, it } from 'vitest';
import {
  buildSublayerTree,
  drawnSublayerIds,
  initialVisibleSublayers,
  isFeatureSublayer,
  leafSublayerIds,
  parseSublayerInfos,
  toggleSublayer,
} from './sublayers';

// Shaped like a cadastre map service, plus a nested group.
const infos = parseSublayerInfos([
  {
    id: 0,
    name: 'Localities',
    parentLayerId: -1,
    subLayerIds: null,
    defaultVisibility: false,
    minScale: 2_000_000,
    type: 'Feature Layer',
  },
  {
    id: 1,
    name: 'Urban',
    parentLayerId: -1,
    subLayerIds: [2, 3],
    defaultVisibility: true,
    type: 'Group Layer',
  },
  {
    id: 2,
    name: 'Urban labels',
    parentLayerId: 1,
    subLayerIds: null,
    defaultVisibility: false,
    type: 'Feature Layer',
  },
  {
    id: 3,
    name: 'Urban parcels',
    parentLayerId: 1,
    subLayerIds: null,
    defaultVisibility: true,
    type: 'Feature Layer',
  },
  {
    id: 4,
    name: 'Rural',
    parentLayerId: -1,
    subLayerIds: [5, 7],
    defaultVisibility: false,
    type: 'Group Layer',
  },
  {
    id: 5,
    name: 'Rural labels',
    parentLayerId: 4,
    subLayerIds: null,
    defaultVisibility: false,
    type: 'Feature Layer',
  },
  {
    id: 7,
    name: 'Rural detail',
    parentLayerId: 4,
    subLayerIds: [8],
    defaultVisibility: true,
    type: 'Group Layer',
  },
  {
    id: 8,
    name: 'Rural parcels',
    parentLayerId: 7,
    subLayerIds: null,
    defaultVisibility: true,
    type: 'Feature Layer',
  },
  {
    id: 9,
    name: 'Imagery',
    parentLayerId: -1,
    subLayerIds: null,
    defaultVisibility: true,
    type: 'Raster Layer',
  },
]);

describe('map service sub-layers', () => {
  it('parses the service metadata into a nested tree', () => {
    expect(infos[0]).toMatchObject({ parentId: null, minScale: 2_000_000, defaultVisibility: false });
    const tree = buildSublayerTree(infos);
    expect(tree.map((node) => node.info.id)).toEqual([0, 1, 4, 9]);
    expect(tree[2]?.children.map((node) => node.info.id)).toEqual([5, 7]);
    expect(tree[2]?.children[1]?.children.map((node) => node.info.id)).toEqual([8]);
  });

  it('starts from the default visibility, or makes the configured ids drawable', () => {
    expect(initialVisibleSublayers(infos, undefined)).toEqual([1, 3, 7, 8, 9]);
    // WebMap visibleLayers list leaves: their groups are turned on.
    expect(initialVisibleSublayers(infos, [3, 8])).toEqual([1, 3, 4, 7, 8]);
    // A group alone shows its default children.
    expect(initialVisibleSublayers(infos, [4])).toEqual([4, 7, 8]);
  });

  it('draws only visible leaves whose ancestors are all visible', () => {
    expect(drawnSublayerIds(infos, [1, 3, 7, 8, 9])).toEqual([3, 9]);
    expect(drawnSublayerIds(infos, [1, 3, 4, 7, 8, 9])).toEqual([3, 8, 9]);
  });

  it('turns ancestors on with a sub-layer, and keeps children when a group goes off', () => {
    expect(toggleSublayer(infos, [], 8, true)).toEqual([4, 7, 8]);
    expect(toggleSublayer(infos, [4, 7, 8], 4, false)).toEqual([7, 8]);
  });

  it('finds leaves and feature sub-layers', () => {
    expect(leafSublayerIds(infos, 4)).toEqual([5, 7, 8].filter((id) => id !== 7));
    expect(leafSublayerIds(infos, 3)).toEqual([3]);
    expect(infos.filter(isFeatureSublayer).map((info) => info.id)).toEqual([0, 2, 3, 5, 8]);
  });
});
