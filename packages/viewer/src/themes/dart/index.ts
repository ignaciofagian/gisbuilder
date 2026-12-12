import { defineLayoutTheme } from '../types';
import { DartLayout } from './DartLayout';

export const dartTheme = defineLayoutTheme({
  id: 'dart',
  title: 'Bottom dock',
  description: 'Cascading windows.',
  wabTheme: 'Dart Theme',
  panelMode: 'multiple',
  component: DartLayout,
});
