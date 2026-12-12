import { SwipeWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { SquareSplitHorizontalIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const swipeWidget = defineWidget({
  type: 'swipe',
  title: 'Swipe',
  icon: SquareSplitHorizontalIcon,
  description:
    'Reveals chosen layers on one side of a draggable divider to compare them with the rest of the map.',
  configSchema: SwipeWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./SwipeWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
