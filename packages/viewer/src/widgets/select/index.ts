import { SelectWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { SquareDashedMousePointerIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

/**
 * Interactive selection on vector layers. The selection lives in the viewer
 * store (`selection`, `setSelection`, `clearSelection`; read it with
 * `useFeatureSelection()`), so other widgets can use it.
 */
export const selectWidget = defineWidget({
  type: 'select',
  title: 'Select',
  icon: SquareDashedMousePointerIcon,
  description: 'Selects features of vector layers by rectangle, polygon, lasso or point.',
  configSchema: SelectWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./SelectWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
