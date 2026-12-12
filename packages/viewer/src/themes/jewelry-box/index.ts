import { defineLayoutTheme } from '../types';
import { JewelryBoxLayout } from './JewelryBoxLayout';

export const jewelryBoxTheme = defineLayoutTheme({
  id: 'jewelry-box',
  title: 'Icon box',
  description:
    'Header, compact icon box at the top corner of the map and one foldable panel docked at its side.',
  wabTheme: 'Jewelry Box Theme',
  panelMode: 'single',
  defaultPanelSide: 'right',
  component: JewelryBoxLayout,
});
