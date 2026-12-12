import { AboutWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { InfoIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const aboutWidget = defineWidget({
  type: 'about',
  title: 'About',
  icon: InfoIcon,
  configSchema: AboutWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./AboutWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
