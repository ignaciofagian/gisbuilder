import { defineLayoutTheme } from '../types';
import { TabLayout } from './TabLayout';

export const tabTheme = defineLayoutTheme({
  id: 'tab',
  title: 'Side tabs',
  description: 'Sidebar with tabs.',
  wabTheme: 'Tab Theme',
  panelMode: 'single',
  defaultPanelSide: 'left',
  component: TabLayout,
});
