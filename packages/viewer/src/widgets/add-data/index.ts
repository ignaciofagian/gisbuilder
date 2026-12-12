import { AddDataWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { FilePlusIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const addDataWidget = defineWidget({
  type: 'add-data',
  title: 'Add data',
  icon: FilePlusIcon,
  description: 'Adds GeoJSON, Shapefile, KML, GPX and CSV files or GeoJSON/ArcGIS URLs to the map.',
  configSchema: AddDataWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./AddDataWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
