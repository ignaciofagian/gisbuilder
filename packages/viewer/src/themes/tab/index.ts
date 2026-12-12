import { defineLayoutTheme } from '../types';
import { TabLayout } from './TabLayout';

export const tabTheme = defineLayoutTheme({
  id: 'tab',
  title: 'Side tabs',
  description: 'Header and a collapsible sidebar of widget tabs that shifts the map when expanded.',
  wabTheme: 'Tab Theme',
  panelMode: 'single',
  defaultPanelSide: 'left',
  component: TabLayout,
});
