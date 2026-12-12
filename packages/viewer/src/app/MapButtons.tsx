import { MapControlButton } from '@/components/map-control';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { WidgetIcon } from '@/core/widgets/WidgetIcon';
import { FloatingPanel, SHEET_CLASS_NAME } from '@/themes/building-blocks/FloatingPanel';
import { useIsNarrow } from '@/themes/building-blocks/hooks';

/** Default size of a map button panel, as WAB's on-screen widget panels. */
const PANEL_SIZE = { width: 360, height: 420 };
/** Distance, in pixels, between the panel and the map edges when it has no button to open next to. */
const PANEL_OFFSET = 56;

/** Where the open button is, in pixels from each edge of the map area. */
export interface PanelAnchor {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Row of icon buttons on the map; each one toggles its widget's panel. */
export function MapButtonToolbar({
  widgets,
  openId,
  onToggle,
}: {
  widgets: readonly ResolvedWidget[];
  openId: string | null;
  onToggle: (widgetId: string, button: HTMLElement) => void;
}) {
  return (
    <div role="toolbar" aria-orientation="horizontal" className="flex gap-1">
      {widgets.map((widget) => (
        <MapControlButton
          key={widget.instance.id}
          label={widget.title}
          aria-pressed={widget.instance.id === openId}
          data-widget-id={widget.instance.id}
          className="aria-pressed:bg-accent aria-pressed:text-accent-foreground"
          onClick={(event) => onToggle(widget.instance.id, event.currentTarget)}
        >
          <WidgetIcon widget={widget} />
        </MapControlButton>
      ))}
    </div>
  );
}

/**
 * The floating panel of the open map button. It belongs to the map, not to
 * the layout theme: it can be moved, resized and minimized, and on narrow
 * screens it becomes a bottom sheet.
 */
export function MapButtonPanel({
  widget,
  anchor,
  onClose,
}: {
  widget: ResolvedWidget | null;
  anchor: PanelAnchor | null;
  onClose: () => void;
}) {
  const narrow = useIsNarrow();
  if (!widget) return null;
  return (
    <PlacedMapButtonPanel
      key={widget.instance.id}
      widget={widget}
      anchor={anchor}
      narrow={narrow}
      onClose={onClose}
    />
  );
}

function PlacedMapButtonPanel({
  widget,
  anchor,
  narrow,
  onClose,
}: {
  widget: ResolvedWidget;
  anchor: PanelAnchor | null;
  narrow: boolean;
  onClose: () => void;
}) {
  const placement = widget.instance.placement;
  const corner = placement.type === 'map-button' ? placement.position : 'top-left';
  const left = corner.endsWith('left');
  const top = corner.startsWith('top');
  const horizontal = left ? { left: anchor?.left ?? PANEL_OFFSET } : { right: anchor?.right ?? PANEL_OFFSET };
  const vertical = top ? { top: anchor?.top ?? PANEL_OFFSET } : { bottom: anchor?.bottom ?? PANEL_OFFSET };
  const used = { width: Object.values(horizontal)[0]!, height: Object.values(vertical)[0]! };

  return (
    <FloatingPanel
      widget={widget}
      open
      mapReady
      front
      zIndex={30}
      onClose={onClose}
      onBringToFront={() => undefined}
      position={{
        ...horizontal,
        ...vertical,
        maxWidth: `calc(100% - ${used.width + 12}px)`,
        maxHeight: `calc(100% - ${used.height + 12}px)`,
      }}
      narrow={narrow ? { normal: { className: SHEET_CLASS_NAME } } : undefined}
      size={PANEL_SIZE}
      resizable
      minSize={{ width: 260, height: 200 }}
      minimizedSize={40}
    />
  );
}
