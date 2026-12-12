import { defineLayoutTheme } from '../types';
import { FoldableLayout } from './FoldableLayout';

export const foldableTheme = defineLayoutTheme({
  id: 'foldable',
  title: 'Side panel',
  description: 'Header with widget icons and one foldable panel docked at the side of the map.',
  wabTheme: 'Foldable Theme',
  panelMode: 'single',
  defaultPanelSide: 'right',
  component: FoldableLayout,
});
