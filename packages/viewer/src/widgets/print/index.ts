import { PrintWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { PrinterIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const printWidget = defineWidget({
  type: 'print',
  title: 'Print',
  icon: PrinterIcon,
  description: 'Exports the current map view as a PDF page or a PNG image.',
  configSchema: PrintWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./PrintWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
