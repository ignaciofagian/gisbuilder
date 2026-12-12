import { LayerAdapterRegistry } from '../registry';
import { arcgisFeatureAdapter } from './arcgis-feature-adapter';
import { arcgisMapImageAdapter } from './arcgis-map-image-adapter';
import { geoJsonAdapter, rasterTilesAdapter, wmsAdapter } from './simple-adapters';
import { vectorStyleAdapter } from './vector-style-adapter';

export function createDefaultLayerAdapterRegistry(): LayerAdapterRegistry {
  return new LayerAdapterRegistry()
    .register(geoJsonAdapter)
    .register(arcgisFeatureAdapter)
    .register(arcgisMapImageAdapter)
    .register(rasterTilesAdapter)
    .register(wmsAdapter)
    .register(vectorStyleAdapter);
}
