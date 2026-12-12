import { ShareWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { Share2Icon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const shareWidget = defineWidget({
  type: 'share',
  title: 'Share',
  icon: Share2Icon,
  configSchema: ShareWidgetConfigSchema,
  placements: ['map-control', 'panel'],
  component: lazyWidget(() => import('./ShareWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
