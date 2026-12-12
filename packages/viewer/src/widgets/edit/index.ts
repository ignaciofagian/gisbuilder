import { EditWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { SquarePenIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const editWidget = defineWidget({
  type: 'edit',
  title: 'Edit',
  icon: SquarePenIcon,
  description: 'Creates, edits and deletes features of GeoJSON layers and editable ArcGIS feature services.',
  configSchema: EditWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./EditWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
