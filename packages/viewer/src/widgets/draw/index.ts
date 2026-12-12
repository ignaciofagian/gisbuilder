import { DrawWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { PencilRulerIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const drawWidget = defineWidget({
  type: 'draw',
  title: 'Draw',
  icon: PencilRulerIcon,
  description: 'Draws and edits markers, lines, shapes and text labels, with export to GeoJSON.',
  configSchema: DrawWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./DrawWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
