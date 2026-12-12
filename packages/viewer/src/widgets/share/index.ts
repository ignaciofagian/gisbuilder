import { ShareWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { Share2Icon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const shareWidget = defineWidget({
  type: 'share',
  title: 'Share',
  icon: Share2Icon,
  configSchema: ShareWidgetConfigSchema,
  placements: ['map-control', 'panel'],
  component: lazy(() => import('./ShareWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
