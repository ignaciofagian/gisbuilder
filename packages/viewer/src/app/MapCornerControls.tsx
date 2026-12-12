import type { MapCorner } from '@ignaciofagian/gisbuilder-config';
import type { IControl } from 'maplibre-gl';
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MapCornerContext } from '@/components/map-control';
import { useAppConfig, useMap, useViewerStore } from '@/core/context';
import type { MapButtonDirection } from '@ignaciofagian/gisbuilder-config';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { WidgetHost } from '@/core/widgets/WidgetHost';
import { MapButtonPanel, MapButtonToolbar, type PanelAnchor } from './MapButtons';
import { isEmptyLayout, mapCornerLayout, type MapCornerItem } from './map-corner-items';

const CORNERS: readonly MapCorner[] = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];

/** A MapLibre control whose only job is to give React a container in a map corner. */
class PortalControl implements IControl {
  readonly container: HTMLDivElement;

  constructor(corner: MapCorner) {
    this.container = document.createElement('div');
    // Two lanes side by side: the rail against the map edge, then the side lane.
    // Both hug the corner's top or bottom edge.
    const direction = corner.endsWith('left') ? 'flex-row' : 'flex-row-reverse';
    const align = corner.startsWith('top') ? 'items-start' : 'items-end';
    this.container.className = `maplibregl-ctrl flex gap-2 ${direction} ${align}`;
  }

  onAdd(): HTMLElement {
    return this.container;
  }

  onRemove(): void {
    this.container.remove();
  }
}

const PANEL_GAP = 8;

function panelAnchor(
  container: HTMLElement,
  button: HTMLElement,
  direction: MapButtonDirection,
): PanelAnchor {
  const area = container.getBoundingClientRect();
  const rect = button.getBoundingClientRect();
  if (direction === 'vertical')
    return {
      left: rect.right - area.left + PANEL_GAP,
      right: area.right - rect.left + PANEL_GAP,
      top: rect.top - area.top,
      bottom: area.bottom - rect.bottom,
    };
  return {
    left: rect.left - area.left,
    right: area.right - rect.right,
    top: rect.bottom - area.top + PANEL_GAP,
    bottom: area.bottom - rect.top + PANEL_GAP,
  };
}

/**
 * Renders the widgets placed on the map, inside MapLibre's corner containers
 * so they stack naturally with native controls such as the attribution.
 * Each corner has two lanes (see `mapCornerLayout`): compact controls such
 * as zoom against the edge, and wide controls and the toolbar of
 * `map-button` widgets beside them. A map button opens its widget in a
 * floating panel of its own, one at a time, independent of the layout
 * theme's panels, as Web AppBuilder's on-screen widgets.
 */
export function MapCornerControls({ widgets }: { widgets: readonly ResolvedWidget[] }) {
  const map = useMap();
  const direction = useAppConfig().layout.mapButtons;
  const [controls] = useState(() => new Map(CORNERS.map((corner) => [corner, new PortalControl(corner)])));
  const openButtonId = useViewerStore((state) => state.openMapButtonId);
  const setOpenButton = useViewerStore((state) => state.setOpenMapButton);
  const [anchor, setAnchor] = useState<PanelAnchor | null>(null);

  const byCorner = new Map(CORNERS.map((corner) => [corner, mapCornerLayout(widgets, corner, direction)]));
  const usedCorners = CORNERS.filter((corner) => !isEmptyLayout(byCorner.get(corner)!)).join(',');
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

  // The panel opens next to its button, away from the corner, as WAB's on-screen panels:
  // below (or above) a row of buttons, beside a column. The button is looked up
  // in the DOM so panels opened on start or by the builder are placed too.
  useLayoutEffect(() => {
    const button = openButtonId
      ? map.getContainer().querySelector<HTMLElement>(`button[data-widget-id="${CSS.escape(openButtonId)}"]`)
      : null;
    // Measuring the layout before paint, then positioning, is what layout effects are for.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAnchor(button ? panelAnchor(map.getContainer(), button, direction) : null);
  }, [map, openButtonId, direction, usedCorners]);

  const toggle = (widgetId: string): void => setOpenButton(openButtonId === widgetId ? null : widgetId);

  const renderItem = (item: MapCornerItem): ReactNode =>
    item.kind === 'control' ? (
      // `contents` keeps the lane's flex layout; the attribute lets the builder preview find the widget.
      <div key={item.widget.instance.id} className="contents" data-widget-id={item.widget.instance.id}>
        <WidgetHost widget={item.widget} />
      </div>
    ) : (
      <MapButtonToolbar
        key={`buttons-${item.widgets[0]!.instance.id}`}
        widgets={item.widgets}
        orientation={direction}
        openId={openButton?.instance.id ?? null}
        onToggle={toggle}
      />
    );

  return (
    <>
      {[...byCorner]
        .filter(([, layout]) => !isEmptyLayout(layout))
        .map(([corner, layout]) => {
          // Lanes align to the corner's side edge, so compact controls keep their width.
          const align = corner.endsWith('left') ? 'items-start' : 'items-end';
          return createPortal(
            <MapCornerContext.Provider value={corner}>
              {[layout.rail, layout.side]
                .filter((lane) => lane.length > 0)
                .map((lane, index) => (
                  <div key={index} className={`flex flex-col gap-2 ${align}`}>
                    {lane.map(renderItem)}
                  </div>
                ))}
            </MapCornerContext.Provider>,
            controls.get(corner)!.container,
            corner,
          );
        })}
      {buttons.length > 0 &&
        createPortal(
          <MapButtonPanel widget={openButton} anchor={anchor} onClose={() => setOpenButton(null)} />,
          map.getContainer(),
          'map-button-panel',
        )}
    </>
  );
}
