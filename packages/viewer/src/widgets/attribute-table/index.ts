import { AttributeTableWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { Table2Icon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const attributeTableWidget = defineWidget({
  type: 'attribute-table',
  title: 'Attribute table',
  icon: Table2Icon,
  description: 'Lists, sorts, searches and exports the attributes of vector layers.',
  configSchema: AttributeTableWidgetConfigSchema,
  placements: ['dock', 'panel'],
  component: lazy(() => import('./AttributeTableWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
