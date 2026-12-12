import { defineLayoutTheme } from '../types';
import { FoldableLayout } from './FoldableLayout';

export const foldableTheme = defineLayoutTheme({
  id: 'foldable',
  title: 'Side panel',
  description: 'Docked side panel.',
  wabTheme: 'Foldable Theme',
  panelMode: 'single',
  defaultPanelSide: 'right',
  component: FoldableLayout,
});
