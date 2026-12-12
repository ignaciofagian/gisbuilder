import type { OverviewMapWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { MapIcon, Minimize2Icon } from 'lucide-react';
import { Map as MapLibreMap, type GeoJSONSource } from 'maplibre-gl';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { MapControlButton, useMapCorner } from '@/components/map-control';
import { Button } from '@/components/ui/button';
import { useAppConfig, useMap, useViewerStore } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { NARROW_QUERY } from '@/themes/building-blocks/hooks';
import { resolveThemeColor } from '@/lib/css-color';
import { useStableValue } from '@/lib/use-stable-value';
import { cn } from '@/lib/utils';
import { basemapStyle, draggedCenter, overviewZoom, viewportPolygon } from './extent';

const EXTENT_SOURCE = 'extent';
const KEYBOARD_PAN_PX = 80;

interface Drag {
  pointerId: number;
  startPointer: [number, number];
  startCenter: [number, number];
  moved: boolean;
}

function isNarrowScreen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.(NARROW_QUERY).matches === true;
}

export default function OverviewMapWidget({ config }: WidgetProps<OverviewMapWidgetConfig>) {
  const main = useMap();
  const { t } = useWidgetTranslation();
  const appConfig = useAppConfig();
  const activeBasemapId = useViewerStore((state) => state.activeBasemapId);
  const corner = useMapCorner();
  // On phones the inset starts collapsed, as in WAB: it would cover much of a small map.
  const [expanded, setExpanded] = useState(() => config.expandedOnStart && !isNarrowScreen());
  const container = useRef<HTMLDivElement>(null);
  const overview = useRef<MapLibreMap | null>(null);
  const drag = useRef<Drag | null>(null);
  const helpId = useId();
  const mapTitle = t('title');

  const basemaps = appConfig.map.basemaps;
  // Same reference while its content is unchanged: the inset map is only rebuilt when the basemap really changes.
  const basemap = useStableValue(
    basemaps.find((candidate) => candidate.id === config.basemapId) ??
      basemaps.find((candidate) => candidate.id === activeBasemapId) ??
      basemaps[0],
  );

  // Create the inset map while expanded; it follows the main map and shows its extent.
  useEffect(() => {
    const element = container.current;
    if (!expanded || !element || !basemap) return;
    const color = config.boxColor ?? resolveThemeColor('--primary', '#2563eb');
    const inset = new MapLibreMap({
      container: element,
      style: basemapStyle(basemap),
      center: main.getCenter(),
      zoom: overviewZoom(main.getZoom(), config.zoomOffset),
      interactive: false,
      attributionControl: false,
      fadeDuration: 0,
      // Accessible name of the inset canvas (MapLibre defaults to the English "Map").
      locale: { 'Map.Title': mapTitle },
    });
    overview.current = inset;

    const install = (): void => {
      if (!inset.getSource(EXTENT_SOURCE))
        inset.addSource(EXTENT_SOURCE, { type: 'geojson', data: viewportPolygon(main) });
      if (!inset.getLayer('extent-fill')) {
        inset.addLayer({
          id: 'extent-fill',
          type: 'fill',
          source: EXTENT_SOURCE,
          paint: { 'fill-color': color, 'fill-opacity': 0.18 },
        });
      }
      if (!inset.getLayer('extent-line')) {
        inset.addLayer({
          id: 'extent-line',
          type: 'line',
          source: EXTENT_SOURCE,
          paint: { 'line-color': color, 'line-width': 2 },
        });
      }
    };
    const sync = (): void => {
      inset.getSource<GeoJSONSource>(EXTENT_SOURCE)?.setData(viewportPolygon(main));
      // While dragging the box, the inset stays still so the pointer math stays stable.
      if (!drag.current)
        inset.jumpTo({ center: main.getCenter(), zoom: overviewZoom(main.getZoom(), config.zoomOffset) });
    };
    inset.on('style.load', install);
    main.on('move', sync);
    main.on('resize', sync);
    return () => {
      main.off('move', sync);
      main.off('resize', sync);
      inset.remove();
      overview.current = null;
    };
  }, [expanded, basemap, main, config.zoomOffset, config.boxColor, mapTitle]);

  const pointerLngLat = (event: PointerEvent<HTMLDivElement>): [number, number] | null => {
    const inset = overview.current;
    if (!inset) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    return inset.unproject([event.clientX - rect.left, event.clientY - rect.top]).toArray();
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    const pointer = pointerLngLat(event);
    if (!pointer || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const center = main.getCenter();
    drag.current = {
      pointerId: event.pointerId,
      startPointer: pointer,
      startCenter: [center.lng, center.lat],
      moved: false,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current;
    const pointer = pointerLngLat(event);
    if (!current || current.pointerId !== event.pointerId || !pointer) return;
    current.moved = true;
    main.setCenter(draggedCenter(current.startCenter, current.startPointer, pointer));
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    drag.current = null;
    // A click without dragging recenters the main map there.
    const pointer = pointerLngLat(event);
    if (!current.moved && pointer) main.easeTo({ center: pointer });
    else main.fire('move');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const offsets: Record<string, [number, number]> = {
      ArrowLeft: [-KEYBOARD_PAN_PX, 0],
      ArrowRight: [KEYBOARD_PAN_PX, 0],
      ArrowUp: [0, -KEYBOARD_PAN_PX],
      ArrowDown: [0, KEYBOARD_PAN_PX],
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    main.panBy(offset);
  };

  if (!expanded) {
    return (
      <MapControlButton label={t('show')} onClick={() => setExpanded(true)}>
        <MapIcon />
      </MapControlButton>
    );
  }

  const alignEnd = corner.endsWith('right');
  return (
    <div
      className="relative overflow-hidden rounded-lg border-2 border-background bg-muted shadow-lg ring-1 ring-border"
      style={{ width: config.width, height: config.height }}
    >
      <div
        ref={container}
        role="application"
        aria-roledescription={t('roleDescription')}
        aria-label={t('title')}
        aria-describedby={helpId}
        tabIndex={0}
        className="size-full cursor-move touch-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          drag.current = null;
        }}
        onKeyDown={onKeyDown}
      />
      <p id={helpId} className="sr-only">
        {t('help')}
      </p>
      <Button
        variant="secondary"
        size="icon-xs"
        aria-label={t('hide')}
        title={t('hideShort')}
        className={cn(
          'absolute top-1 z-10 opacity-80 shadow-sm hover:opacity-100',
          alignEnd ? 'left-1' : 'right-1',
        )}
        onClick={() => setExpanded(false)}
      >
        <Minimize2Icon />
      </Button>
    </div>
  );
}
