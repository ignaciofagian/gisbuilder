import { SplashWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { PanelTopIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const splashWidget = defineWidget({
  type: 'splash',
  title: 'Splash',
  icon: PanelTopIcon,
  configSchema: SplashWidgetConfigSchema,
  placements: ['overlay'],
  component: lazy(() => import('./SplashWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
