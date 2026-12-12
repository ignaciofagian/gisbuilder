import { defineLayoutTheme } from '../types';
import { JewelryBoxLayout } from './JewelryBoxLayout';

export const jewelryBoxTheme = defineLayoutTheme({
  id: 'jewelry-box',
  title: 'Header icons',
  description:
    'Header with the widget icons, one foldable panel docked at the side; a compact icon box when the header is hidden.',
  wabTheme: 'Jewelry Box Theme',
  panelMode: 'single',
  defaultPanelSide: 'right',
  component: JewelryBoxLayout,
});
