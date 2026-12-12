import { useRef, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { WidgetIcon } from '@/core/widgets/WidgetIcon';
import type { LayoutSlots } from '../types';
import { useEverOpened, usePanelFocus } from './hooks';
import { PanelBody, PanelFrame } from './PanelFrame';

export interface ActivePanelProps {
  slots: LayoutSlots;
  /** Positioning and size classes (docked side panel, card, bottom sheet...). */
  className?: string;
  style?: CSSProperties;
  /** Extra header actions (e.g. fold). */
  actions?: ReactNode;
  /** Ref to the panel frame, e.g. to move the focus into it. */
  frameRef?: RefObject<HTMLElement | null>;
  /** Show the close button (and close with Escape). Defaults to `true`. */
  closable?: boolean;
}

/**
 * Shows the front-most open `panel` widget in a single frame (themes with
 * `panelMode: 'single'`). Widgets stay mounted after their first opening so
 * their state survives closing and reopening; the frame is hidden when no
 * panel is open.
 */
export function ActivePanel({
  slots,
  className,
  style,
  actions,
  frameRef: externalRef,
  closable = true,
}: ActivePanelProps) {
  const { panels, widgets, mapReady } = slots;
  const everOpened = useEverOpened(panels.openIds);
  const internalRef = useRef<HTMLElement>(null);
  const frameRef = externalRef ?? internalRef;
  const active = widgets.panel.find((widget) => widget.instance.id === panels.activeId);
  usePanelFocus(frameRef, active?.instance.id ?? null);

  if (!active && everOpened.size === 0) return null;

  return (
    <PanelFrame
      ref={frameRef}
      hidden={!active}
      title={active?.title ?? ''}
      icon={active && <WidgetIcon widget={active} />}
      onClose={closable ? () => panels.closeAll() : undefined}
      actions={actions}
      className={className}
      style={style}
      data-panel-id={active?.instance.id}
    >
      {widgets.panel
        .filter((widget) => everOpened.has(widget.instance.id))
        .map((widget) => (
          <PanelBody
            key={widget.instance.id}
            widget={widget}
            mapReady={mapReady}
            hidden={widget.instance.id !== active?.instance.id}
          />
        ))}
    </PanelFrame>
  );
}
