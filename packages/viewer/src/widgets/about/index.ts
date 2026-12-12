import { AboutWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { InfoIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const aboutWidget = defineWidget({
  type: 'about',
  title: 'About',
  icon: InfoIcon,
  configSchema: AboutWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./AboutWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
