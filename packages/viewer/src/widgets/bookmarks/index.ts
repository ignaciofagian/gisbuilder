import { BookmarksWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { BookmarkIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const bookmarksWidget = defineWidget({
  type: 'bookmarks',
  title: 'Bookmarks',
  icon: BookmarkIcon,
  configSchema: BookmarksWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./BookmarksWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
