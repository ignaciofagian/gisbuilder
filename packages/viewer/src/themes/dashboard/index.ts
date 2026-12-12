import { defineLayoutTheme } from '../types';
import { DashboardLayout } from './DashboardLayout';

export const dashboardTheme = defineLayoutTheme({
  id: 'dashboard',
  title: 'Dashboard',
  description: 'Cards around the map, all visible at once.',
  wabTheme: 'Dashboard Theme',
  panelMode: 'multiple',
  component: DashboardLayout,
});
