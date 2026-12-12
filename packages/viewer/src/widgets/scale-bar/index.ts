import { ScaleBarWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { RulerIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const scaleBarWidget = defineWidget({
  type: 'scale-bar',
  title: 'Scale bar',
  icon: RulerIcon,
  configSchema: ScaleBarWidgetConfigSchema,
  placements: ['map-control'],
  mapControlSize: 'wide',
  component: lazy(() => import('./ScaleBarWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
