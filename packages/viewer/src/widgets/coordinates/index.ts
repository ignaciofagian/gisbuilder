import { CoordinatesWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { CrosshairIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const coordinatesWidget = defineWidget({
  type: 'coordinates',
  title: 'Coordinates',
  icon: CrosshairIcon,
  configSchema: CoordinatesWidgetConfigSchema,
  placements: ['map-control'],
  mapControlSize: 'wide',
  component: lazy(() => import('./CoordinatesWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
