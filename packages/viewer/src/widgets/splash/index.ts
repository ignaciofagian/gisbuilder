import { SplashWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { PanelTopIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const splashWidget = defineWidget({
  type: 'splash',
  title: 'Splash',
  icon: PanelTopIcon,
  configSchema: SplashWidgetConfigSchema,
  placements: ['overlay'],
  component: lazyWidget(() => import('./SplashWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
