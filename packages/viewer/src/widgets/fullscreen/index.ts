import { FullscreenWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { MaximizeIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const fullscreenWidget = defineWidget({
  type: 'fullscreen',
  title: 'Full screen',
  icon: MaximizeIcon,
  configSchema: FullscreenWidgetConfigSchema,
  placements: ['map-control'],
  component: lazyWidget(() => import('./FullscreenWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
