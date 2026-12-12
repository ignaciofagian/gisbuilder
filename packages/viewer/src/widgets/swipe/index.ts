import { SwipeWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { SquareSplitHorizontalIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const swipeWidget = defineWidget({
  type: 'swipe',
  title: 'Swipe',
  icon: SquareSplitHorizontalIcon,
  description:
    'Reveals chosen layers on one side of a draggable divider to compare them with the rest of the map.',
  configSchema: SwipeWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./SwipeWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
