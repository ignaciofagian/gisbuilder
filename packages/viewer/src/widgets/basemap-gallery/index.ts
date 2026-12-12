import { BasemapGalleryWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { MapIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const basemapGalleryWidget = defineWidget({
  type: 'basemap-gallery',
  title: 'Basemaps',
  icon: MapIcon,
  configSchema: BasemapGalleryWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./BasemapGalleryWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
