import type { MapCorner } from '@ignaciofagian/gisbuilder-config';
import { createContext, useContext, type ComponentProps, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/** The map corner a control widget is rendered in, so it can orient tooltips and menus. */
export const MapCornerContext = createContext<MapCorner>('top-left');

export function useMapCorner(): MapCorner {
  return useContext(MapCornerContext);
}

function tooltipSide(corner: MapCorner): 'left' | 'right' {
  return corner.endsWith('left') ? 'right' : 'left';
}

export interface MapControlButtonProps extends ComponentProps<typeof Button> {
  label: string;
  /** Inside a `MapControlGroup`: no own border or shadow. */
  grouped?: boolean;
}

/** Icon button with tooltip, styled consistently for map controls. */
export function MapControlButton({
  label,
  grouped = false,
  className,
  children,
  ...props
}: MapControlButtonProps) {
  const corner = useMapCorner();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant={grouped ? 'ghost' : 'outline'}
          size="icon"
          aria-label={label}
          className={cn(
            'size-9',
            // Opaque in dark mode too, like grouped controls: the outline variant is see-through there.
            grouped
              ? 'rounded-none'
              : 'bg-background shadow-md dark:border-border dark:bg-background dark:hover:bg-accent',
            className,
          )}
          {...props}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side={tooltipSide(corner)}>{label}</TooltipContent>
    </Tooltip>
  );
}

/** Vertically joined control buttons (e.g. zoom in / zoom out). */
export function MapControlGroup({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'flex flex-col divide-y overflow-hidden rounded-md border bg-background shadow-md',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Small floating card for control widgets that show text (coordinates...). */
export function MapControlSurface({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'rounded-md border bg-background/90 px-2 py-1 text-xs shadow-md backdrop-blur',
        className,
      )}
    >
      {children}
    </div>
  );
}
