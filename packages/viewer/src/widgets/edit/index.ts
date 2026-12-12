import { EditWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { SquarePenIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const editWidget = defineWidget({
  type: 'edit',
  title: 'Edit',
  icon: SquarePenIcon,
  description: 'Creates, edits and deletes features of GeoJSON layers and editable ArcGIS feature services.',
  configSchema: EditWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./EditWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
