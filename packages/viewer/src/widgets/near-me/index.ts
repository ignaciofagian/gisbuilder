import { NearMeWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { RadarIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const nearMeWidget = defineWidget({
  type: 'near-me',
  title: 'Near me',
  icon: RadarIcon,
  description: 'Lists the features of some layers within a distance of an address, your position or a point.',
  configSchema: NearMeWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./NearMeWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
