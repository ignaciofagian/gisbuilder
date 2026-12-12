import { LayerListWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { LayersIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const layerListWidget = defineWidget({
  type: 'layer-list',
  title: 'Layers',
  icon: LayersIcon,
  configSchema: LayerListWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./LayerListWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
