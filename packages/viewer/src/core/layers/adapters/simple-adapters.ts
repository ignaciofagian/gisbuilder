import type { FilterSpecification, GeoJSONSource, GeoJSONSourceSpecification } from 'maplibre-gl';
import { whereToFilterExpression } from '@/lib/sql-where';
import { combineFilterExpressions, type LayerFilter } from '../filters';
import { addRasterLayer, addStyleLayers } from '../style-layers';
import type { LayerAdapter } from '../types';

export const geoJsonAdapter: LayerAdapter<'geojson'> = {
  type: 'geojson',
  add(context) {
    const { map, layer, sourceId } = context;
    map.addSource(sourceId, {
      type: 'geojson',
      data: layer.source.data as GeoJSONSourceSpecification['data'],
      ...(layer.attribution ? { attribution: layer.attribution } : {}),
    });
    const styleLayerIds = addStyleLayers(context, layer.style);
    // Runtime filters are ANDed with each style layer's own filter.
    const ownFilters = new Map(
      layer.style.map((styleLayer) => [
        `${context.styleLayerIdPrefix}${styleLayer.id}`,
        (styleLayer as { filter?: FilterSpecification }).filter,
      ]),
    );
    const applyFilter = (filter: LayerFilter | null): void => {
      const extra = filter?.where ? whereToFilterExpression(filter.where) : null;
      for (const id of styleLayerIds) {
        if (map.getLayer(id)) map.setFilter(id, combineFilterExpressions(ownFilters.get(id), extra) ?? null);
      }
    };
    const initialFilter = context.getFilter();
    if (initialFilter) applyFilter(initialFilter);
    const { data } = layer.source;
    return {
      styleLayerIds,
      onFilterChange: applyFilter,
      // Remote documents are fetched again; inline data is updated through the layer manager.
      ...(typeof data === 'string'
        ? { refresh: () => map.getSource<GeoJSONSource>(sourceId)?.setData(data) }
        : {}),
    };
  },
};

export const rasterTilesAdapter: LayerAdapter<'raster-tiles'> = {
  type: 'raster-tiles',
  add(context) {
    const { tiles, tileSize, scheme } = context.layer.source;
    return { styleLayerIds: addRasterLayer(context, { type: 'raster', tiles, tileSize, scheme }) };
  },
};

export const wmsAdapter: LayerAdapter<'wms'> = {
  type: 'wms',
  add(context) {
    const source = context.layer.source;
    const params = new URLSearchParams({
      service: 'WMS',
      request: 'GetMap',
      version: source.version,
      layers: source.layers.join(','),
      styles: source.styles.join(','),
      format: source.format,
      transparent: String(source.transparent),
      width: String(source.tileSize),
      height: String(source.tileSize),
      [source.version === '1.3.0' ? 'crs' : 'srs']: 'EPSG:3857',
    });
    const separator = source.url.includes('?') ? '&' : '?';
    // The bbox placeholder must not be URL-encoded, so it is appended verbatim.
    const tileUrl = `${source.url}${separator}${params.toString()}&bbox={bbox-epsg-3857}`;
    return {
      styleLayerIds: addRasterLayer(context, { type: 'raster', tiles: [tileUrl], tileSize: source.tileSize }),
    };
  },
};
