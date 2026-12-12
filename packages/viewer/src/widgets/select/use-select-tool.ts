import type { SelectTool } from '@ignaciofagian/gisbuilder-config';
import type { Geometry, Point, Polygon } from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMap } from '@/core/context';
import { resolveDrawColors } from '@/lib/draw';
import { ShapeSketcher, type SketchShape } from '@/lib/shape-sketcher';
import { useMapTool } from '@/lib/use-map-tool';

/** Terra Draw shape used by each select tool. */
const SHAPE_BY_TOOL: Record<SelectTool, SketchShape> = {
  rectangle: 'rectangle',
  polygon: 'polygon',
  lasso: 'freehand',
  point: 'point',
};

/** A clicked point widened to a small screen-space box, so points and thin lines can be hit. */
function pointArea(map: MapLibreMap, point: Point, tolerancePx: number): Polygon {
  const [lng = 0, lat = 0] = point.coordinates;
  const center = map.project([lng, lat]);
  const corners = [
    [center.x - tolerancePx, center.y - tolerancePx],
    [center.x + tolerancePx, center.y - tolerancePx],
    [center.x + tolerancePx, center.y + tolerancePx],
    [center.x - tolerancePx, center.y + tolerancePx],
  ].map(([x = 0, y = 0]) => map.unproject([x, y]).toArray());
  const first = corners[0] ?? [lng, lat];
  return { type: 'Polygon', coordinates: [[...corners, first]] };
}

export interface SelectToolState {
  activeTool: SelectTool | null;
  toggleTool: (tool: SelectTool) => void;
  stop: () => void;
}

/**
 * Arms a select tool: every shape the user draws is turned into a selection
 * area (points become a small box). The tool stays armed until toggled off,
 * replaced by another map tool, or the panel closes.
 */
export function useSelectTool(
  widgetId: string,
  tolerancePx: number,
  onArea: (area: Geometry) => void,
): SelectToolState {
  const map = useMap();
  const sketcher = useRef<ShapeSketcher | null>(null);
  const [activeTool, setActiveTool] = useState<SelectTool | null>(null);
  const onAreaRef = useRef(onArea);
  useEffect(() => {
    onAreaRef.current = onArea;
  }, [onArea]);

  const onRelease = useCallback(() => {
    sketcher.current?.stop();
    setActiveTool(null);
  }, []);
  const mapTool = useMapTool(widgetId, onRelease, true);

  useEffect(() => {
    const created = new ShapeSketcher({
      map,
      id: `select-${widgetId}`,
      colors: resolveDrawColors(),
      keepShape: false,
      onShape: (feature) => {
        const { geometry } = feature;
        onAreaRef.current(geometry.type === 'Point' ? pointArea(map, geometry, tolerancePx) : geometry);
      },
    });
    sketcher.current = created;
    return () => {
      created.destroy();
      sketcher.current = null;
    };
  }, [map, widgetId, tolerancePx]);

  const toggleTool = useCallback(
    (tool: SelectTool) => {
      if (activeTool === tool) {
        mapTool.release();
        return;
      }
      mapTool.activate();
      sketcher.current?.start(SHAPE_BY_TOOL[tool]);
      setActiveTool(tool);
    },
    [activeTool, mapTool],
  );

  return { activeTool, toggleTool, stop: mapTool.release };
}
