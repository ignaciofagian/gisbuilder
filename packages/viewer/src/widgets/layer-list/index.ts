import { LayerListWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { LayersIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const layerListWidget = defineWidget({
  type: 'layer-list',
  title: 'Layers',
  icon: LayersIcon,
  configSchema: LayerListWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./LayerListWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
