import type { Polygon } from 'geojson';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMap } from '@/core/context';
import { resolveDrawColors } from '@/lib/draw';
import { ShapeSketcher, type SketchShape } from '@/lib/shape-sketcher';
import { useMapTool } from '@/lib/use-map-tool';

export type AreaTool = Exclude<SketchShape, 'point'>;

export interface AreaSketch {
  /** The finished area, kept on the map until cleared. */
  area: Polygon | null;
  activeTool: AreaTool | null;
  start: (tool: AreaTool) => void;
  stop: () => void;
  clear: () => void;
}

/** Lets the user draw one area (rectangle, polygon or freehand) to restrict a query. */
export function useAreaSketch(widgetId: string): AreaSketch {
  const map = useMap();
  const sketcher = useRef<ShapeSketcher | null>(null);
  const [area, setArea] = useState<Polygon | null>(null);
  const [activeTool, setActiveTool] = useState<AreaTool | null>(null);

  const onRelease = useCallback(() => {
    sketcher.current?.stop();
    setActiveTool(null);
  }, []);
  const mapTool = useMapTool(widgetId, onRelease, true);

  useEffect(() => {
    const created = new ShapeSketcher({
      map,
      id: `query-${widgetId}`,
      colors: resolveDrawColors(),
      keepShape: true,
      onShape: (feature) => {
        if (feature.geometry.type === 'Polygon') setArea(feature.geometry);
        // One area is enough: hand map clicks back once it is drawn.
        mapTool.release();
      },
    });
    sketcher.current = created;
    return () => {
      created.destroy();
      sketcher.current = null;
    };
  }, [map, widgetId, mapTool]);

  const start = useCallback(
    (tool: AreaTool) => {
      mapTool.activate();
      sketcher.current?.start(tool);
      setActiveTool(tool);
    },
    [mapTool],
  );

  const clear = useCallback(() => {
    sketcher.current?.clear();
    setArea(null);
  }, []);

  return { area, activeTool, start, stop: mapTool.release, clear };
}
