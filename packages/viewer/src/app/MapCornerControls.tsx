import type { MapCorner } from '@ignaciofagian/gisbuilder-config';
import type { IControl } from 'maplibre-gl';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MapCornerContext } from '@/components/map-control';
import { useMap } from '@/core/context';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { WidgetHost } from '@/core/widgets/WidgetHost';
import { MapButtonPanel, MapButtonToolbar, type PanelAnchor } from './MapButtons';
import { initialMapButtonId, mapCornerItems } from './map-corner-items';

const CORNERS: readonly MapCorner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

/** A MapLibre control whose only job is to give React a container in a map corner. */
class PortalControl implements IControl {
  readonly container: HTMLDivElement;

  constructor(corner: MapCorner) {
    this.container = document.createElement('div');
    // Align controls to their corner's edge: stretching would widen compact controls
    // (zoom, home) to the width of wide ones (search) in the same corner.
    const align = corner.endsWith('left') ? 'items-start' : 'items-end';
    this.container.className = `maplibregl-ctrl flex flex-col gap-2 ${align}`;
  }

  onAdd(): HTMLElement {
    return this.container;
  }

  onRemove(): void {
    this.container.remove();
  }
}

/**
 * Renders the widgets placed on the map, inside MapLibre's corner containers
 * so they stack naturally with native controls such as the attribution:
 * `map-control` widgets as they are, and `map-button` widgets as a toolbar of
 * icon buttons that open them, one at a time, in a floating panel of their
 * own, independent of the layout theme's panels.
 */
export function MapCornerControls({ widgets }: { widgets: readonly ResolvedWidget[] }) {
  const map = useMap();
  const [controls] = useState(() => new Map(CORNERS.map((corner) => [corner, new PortalControl(corner)])));
  const [openButtonId, setOpenButtonId] = useState(() => initialMapButtonId(widgets));
  const [anchor, setAnchor] = useState<PanelAnchor | null>(null);

  const byCorner = new Map(CORNERS.map((corner) => [corner, mapCornerItems(widgets, corner)]));
  const usedCorners = CORNERS.filter((corner) => byCorner.get(corner)!.length > 0).join(',');
  const buttons = widgets.filter((widget) => widget.instance.placement.type === 'map-button');
  const openButton = buttons.find((widget) => widget.instance.id === openButtonId) ?? null;

  useEffect(() => {
    const added = usedCorners
      .split(',')
      .filter(Boolean)
      .map((corner) => {
        const control = controls.get(corner as MapCorner)!;
        map.addControl(control, corner as MapCorner);
        return control;
      });
    return () => added.forEach((control) => map.removeControl(control));
  }, [map, controls, usedCorners]);

  // The panel opens next to its button, on the side away from the corner, as WAB's on-screen panels.
  const toggle = (widgetId: string, button: HTMLElement): void => {
    const area = map.getContainer().getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    setAnchor({
      left: rect.left - area.left,
      right: area.right - rect.right,
      top: rect.bottom - area.top + 8,
      bottom: area.bottom - rect.top + 8,
    });
    setOpenButtonId((current) => (current === widgetId ? null : widgetId));
  };

  return (
    <>
      {[...byCorner]
        .filter(([, items]) => items.length > 0)
        .map(([corner, items]) =>
          createPortal(
            <MapCornerContext.Provider value={corner}>
              {items.map((item) =>
                item.kind === 'control' ? (
                  // `contents` keeps the corner's flex layout; the attribute lets the builder preview find the widget.
                  <div
                    key={item.widget.instance.id}
                    className="contents"
                    data-widget-id={item.widget.instance.id}
                  >
                    <WidgetHost widget={item.widget} />
                  </div>
                ) : (
                  <MapButtonToolbar
                    key={`buttons-${item.widgets[0]!.instance.id}`}
                    widgets={item.widgets}
                    openId={openButton?.instance.id ?? null}
                    onToggle={toggle}
                  />
                ),
              )}
            </MapCornerContext.Provider>,
            controls.get(corner)!.container,
            corner,
          ),
        )}
      {buttons.length > 0 &&
        createPortal(
          <MapButtonPanel widget={openButton} anchor={anchor} onClose={() => setOpenButtonId(null)} />,
          map.getContainer(),
          'map-button-panel',
        )}
    </>
  );
}
