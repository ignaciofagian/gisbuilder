import { defineLayoutTheme } from '../types';
import { JewelryBoxLayout } from './JewelryBoxLayout';

export const jewelryBoxTheme = defineLayoutTheme({
  id: 'jewelry-box',
  title: 'Header icons',
  description: 'Foldable side panel.',
  wabTheme: 'Jewelry Box Theme',
  panelMode: 'single',
  defaultPanelSide: 'right',
  component: JewelryBoxLayout,
});
