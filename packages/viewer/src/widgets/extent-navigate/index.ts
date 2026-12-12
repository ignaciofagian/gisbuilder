import { ExtentNavigateWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { HistoryIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const extentNavigateWidget = defineWidget({
  type: 'extent-navigate',
  title: 'Previous and next view',
  icon: HistoryIcon,
  configSchema: ExtentNavigateWidgetConfigSchema,
  placements: ['map-control'],
  component: lazyWidget(() => import('./ExtentNavigateWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
