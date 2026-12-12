import { defineLayoutTheme } from '../types';
import { DartLayout } from './DartLayout';

export const dartTheme = defineLayoutTheme({
  id: 'dart',
  title: 'Bottom dock',
  description:
    'Minimizable dock bar centered at the bottom of the map; several floating panels that cascade and can be moved, resized and minimized.',
  wabTheme: 'Dart Theme',
  panelMode: 'multiple',
  component: DartLayout,
});
