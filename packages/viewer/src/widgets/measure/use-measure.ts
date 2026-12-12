import type { MeasureTool, MeasureWidgetConfig, UnitSystem } from '@ignaciofagian/gisbuilder-config';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMap, useViewerContext } from '@/core/context';
import { useWidgetTranslation, type Translate } from '@/core/i18n';
import { formatCoordinates } from '@/lib/coordinates';
import { resolveDrawColors } from '@/lib/draw';
import { MeasureSession } from './measure-session';
import type { Measurement } from './measurement';
import { formatArea, formatDistance } from './units';

export interface MeasureFormatter {
  primary: (measurement: Measurement) => string;
  secondary: (measurement: Measurement) => string | null;
}

function createFormatter(
  config: MeasureWidgetConfig,
  system: UnitSystem,
  locale: string,
  t: Translate,
): MeasureFormatter {
  return {
    primary(measurement) {
      switch (measurement.tool) {
        case 'distance':
          return formatDistance(measurement.meters, system, locale);
        case 'area':
          return formatArea(measurement.squareMeters, system, locale);
        case 'location':
          return formatCoordinates(
            measurement.lngLat[0],
            measurement.lngLat[1],
            config.locationFormat,
            config.locationPrecision,
          );
      }
    },
    secondary(measurement) {
      switch (measurement.tool) {
        case 'distance':
          return t('result.segments', {
            count: measurement.segments,
            formatted: measurement.segments.toLocaleString(locale),
          });
        case 'area':
          return t('result.perimeter', {
            value: formatDistance(measurement.perimeterMeters, system, locale),
          });
        case 'location':
          return t('result.coordinates');
      }
    },
  };
}

export interface MeasureState {
  activeTool: MeasureTool | null;
  measurement: Measurement | null;
  unitSystem: UnitSystem;
  formatter: MeasureFormatter;
  setUnitSystem: (system: UnitSystem) => void;
  /** Starts the tool, or stops it when it is already active. */
  toggleTool: (tool: MeasureTool) => void;
  stop: () => void;
  clear: () => void;
}

/**
 * Wires a `MeasureSession` to React and to the viewer store: while a tool is
 * active the widget owns map clicks (`activeMapToolId`), and it steps back
 * when another tool takes over or its panel is closed.
 */
export function useMeasure(
  widgetId: string,
  config: MeasureWidgetConfig,
  stopWhenPanelCloses: boolean,
): MeasureState {
  const map = useMap();
  const { store } = useViewerContext();
  const { t, locale } = useWidgetTranslation();
  const sessionRef = useRef<MeasureSession | null>(null);
  const [activeTool, setActiveTool] = useState<MeasureTool | null>(null);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);
  const [unitSystem, setUnitSystem] = useState<UnitSystem>(config.defaultUnitSystem);
  const formatter = useMemo(
    () => createFormatter(config, unitSystem, locale, t),
    [config, unitSystem, locale, t],
  );

  useEffect(() => {
    const session = new MeasureSession({
      map,
      id: widgetId,
      colors: resolveDrawColors(),
      onMeasure: setMeasurement,
    });
    sessionRef.current = session;
    return () => {
      session.destroy();
      sessionRef.current = null;
      if (store.getState().activeMapToolId === widgetId) store.getState().setActiveMapTool(null);
    };
  }, [map, store, widgetId]);

  useEffect(() => {
    sessionRef.current?.setLabelFormatter(formatter.primary);
  }, [formatter.primary]);

  const stop = useCallback((): void => {
    sessionRef.current?.stop();
    setActiveTool(null);
    if (store.getState().activeMapToolId === widgetId) store.getState().setActiveMapTool(null);
  }, [store, widgetId]);

  const toggleTool = useCallback(
    (tool: MeasureTool): void => {
      const session = sessionRef.current;
      if (!session) return;
      if (session.activeTool === tool) {
        stop();
        return;
      }
      store.getState().setActiveMapTool(widgetId);
      session.start(tool);
      setActiveTool(tool);
    },
    [store, widgetId, stop],
  );

  const clear = useCallback((): void => sessionRef.current?.clear(), []);

  // Step back when another map tool takes over, or when the panel showing this widget closes.
  useEffect(
    () =>
      store.subscribe((state) => {
        if (!sessionRef.current?.activeTool) return;
        const replaced = state.activeMapToolId !== widgetId;
        const hidden = stopWhenPanelCloses && !state.openPanelIds.includes(widgetId);
        if (replaced || hidden) stop();
      }),
    [store, widgetId, stopWhenPanelCloses, stop],
  );

  return { activeTool, measurement, unitSystem, formatter, setUnitSystem, toggleTool, stop, clear };
}
