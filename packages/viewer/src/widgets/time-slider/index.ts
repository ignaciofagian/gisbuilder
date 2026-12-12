import { TimeSliderWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { CalendarClockIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const timeSliderWidget = defineWidget({
  type: 'time-slider',
  title: 'Time Slider',
  icon: CalendarClockIcon,
  description: 'Plays time-aware layers through time, step by step.',
  configSchema: TimeSliderWidgetConfigSchema,
  placements: ['map-control', 'panel'],
  mapControlSize: 'wide',
  defaultPlacement: { type: 'map-control', position: 'bottom-left', order: 0 },
  component: lazy(() => import('./TimeSliderWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
