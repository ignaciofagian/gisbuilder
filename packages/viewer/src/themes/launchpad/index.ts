import { defineLayoutTheme } from '../types';
import { LaunchpadLayout } from './LaunchpadLayout';

export const launchpadTheme = defineLayoutTheme({
  id: 'launchpad',
  title: 'Floating windows',
  description:
    'Floating title box, bottom-left anchor bar and several floating panels tiled side by side, which can be moved, resized and minimized.',
  wabTheme: 'Launchpad Theme',
  panelMode: 'multiple',
  component: LaunchpadLayout,
});
