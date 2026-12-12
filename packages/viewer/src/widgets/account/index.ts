import { AccountWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { CircleUserRoundIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const accountWidget = defineWidget({
  type: 'account',
  title: 'Account',
  icon: CircleUserRoundIcon,
  description: 'Shows who is signed in to secured services and lets users sign in or out.',
  configSchema: AccountWidgetConfigSchema,
  placements: ['map-control', 'panel'],
  component: lazyWidget(() => import('./AccountWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
