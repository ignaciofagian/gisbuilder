import { defineLayoutTheme } from '../types';
import { LaunchpadLayout } from './LaunchpadLayout';

export const launchpadTheme = defineLayoutTheme({
  id: 'launchpad',
  title: 'Floating windows',
  description: 'Tiled windows.',
  wabTheme: 'Launchpad Theme',
  panelMode: 'multiple',
  component: LaunchpadLayout,
});
