import type { ScaleBarWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { useMap } from '@/core/context';
import type { WidgetProps } from '@/core/widgets/types';

/** Wraps MapLibre's native scale control, mounted inside the widget's own container. */
export default function ScaleBarWidget({ config }: WidgetProps<ScaleBarWidgetConfig>) {
  const map = useMap();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const control = new maplibregl.ScaleControl({ unit: config.unit, maxWidth: config.maxWidth });
    const element = control.onAdd(map);
    element.classList.remove('maplibregl-ctrl');
    container.appendChild(element);
    return () => control.onRemove();
  }, [map, config.unit, config.maxWidth]);

  return <div ref={containerRef} className="pointer-events-none" />;
}
