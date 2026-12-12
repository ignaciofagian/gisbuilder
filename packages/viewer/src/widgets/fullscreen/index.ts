import { FullscreenWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { MaximizeIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const fullscreenWidget = defineWidget({
  type: 'fullscreen',
  title: 'Full screen',
  icon: MaximizeIcon,
  configSchema: FullscreenWidgetConfigSchema,
  placements: ['map-control'],
  component: lazy(() => import('./FullscreenWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
