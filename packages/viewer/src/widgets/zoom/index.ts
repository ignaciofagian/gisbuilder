import { ZoomWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { ZoomInIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const zoomWidget = defineWidget({
  type: 'zoom',
  title: 'Zoom',
  icon: ZoomInIcon,
  configSchema: ZoomWidgetConfigSchema,
  placements: ['map-control'],
  component: lazy(() => import('./ZoomWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
