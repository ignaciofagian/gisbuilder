import type { LayerSourceType } from '@ignaciofagian/gisbuilder-config';
import {
  BracesIcon,
  Grid2x2Icon,
  ImageIcon,
  LayersIcon,
  ServerIcon,
  ShapesIcon,
  type LucideIcon,
} from 'lucide-react';

export const SOURCE_ICONS: Record<LayerSourceType, LucideIcon> = {
  'arcgis-feature': ShapesIcon,
  'arcgis-map-image': ImageIcon,
  'raster-tiles': Grid2x2Icon,
  wms: ServerIcon,
  geojson: BracesIcon,
  'vector-style': LayersIcon,
};
