import { BookmarksWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { BookmarkIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const bookmarksWidget = defineWidget({
  type: 'bookmarks',
  title: 'Bookmarks',
  icon: BookmarkIcon,
  configSchema: BookmarksWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./BookmarksWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
