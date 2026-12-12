import { ExtentNavigateWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { HistoryIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const extentNavigateWidget = defineWidget({
  type: 'extent-navigate',
  title: 'Previous and next view',
  icon: HistoryIcon,
  configSchema: ExtentNavigateWidgetConfigSchema,
  placements: ['map-control'],
  component: lazy(() => import('./ExtentNavigateWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
