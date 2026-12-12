import type { CSSProperties, ReactNode, Ref } from 'react';
import { useCoreTranslation } from '@/core/i18n';
import { cn } from '@/lib/utils';
import type { LayoutSlots } from '../types';
import { DockDrawer } from './DockDrawer';

export interface MapAreaProps {
  slots: LayoutSlots;
  /** Theme chrome floating over the map (launchers, title boxes, floating panels). */
  children?: ReactNode;
  className?: string;
  /** Style of the map region, typically `mapInsetStyle(...)`. */
  style?: CSSProperties;
  ref?: Ref<HTMLDivElement>;
}

/**
 * The map with the dock drawer below it. The drawer takes its own room
 * instead of covering the map, so it never hides the bottom corner controls.
 * Children are positioned relative to the map region.
 */
export function MapArea({ slots, children, className, style, ref }: MapAreaProps) {
  const { t } = useCoreTranslation();
  return (
    <main aria-label={t('mapArea.label')} className={cn('flex min-h-0 min-w-0 flex-1 flex-col', className)}>
      <div ref={ref} style={style} className="relative min-h-0 flex-1 overflow-hidden">
        {slots.map}
        {children}
      </div>
      <DockDrawer slots={slots} />
    </main>
  );
}
