import type { DrawStyle, DrawTool, DrawWidgetConfig, UnitSystem } from '@ignaciofagian/gisbuilder-config';
import type { FeatureCollection } from 'geojson';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { GeoJSONStoreFeatures } from 'terra-draw';
import { useAppConfig, useMap } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { resolveThemeColor } from '@/lib/css-color';
import { resolveDrawColors } from '@/lib/draw';
import { createGeoJsonOverlay, type GeoJsonOverlay } from '@/lib/map-overlay';
import { useMapTool } from '@/lib/use-map-tool';
import { shapeStyle } from './draw-features';
import { DrawSession } from './draw-session';
import { drawLabels } from './labels';

export type ActiveTool = DrawTool | 'select';

export interface DrawState {
  activeTool: ActiveTool | null;
  style: DrawStyle;
  text: string;
  selectedMode: string | null;
  shapeCount: number;
  canUndo: boolean;
  canRedo: boolean;
  showMeasurements: boolean;
  unitSystem: UnitSystem;
  toggleTool: (tool: ActiveTool) => void;
  stop: () => void;
  setStyle: (patch: Partial<DrawStyle>) => void;
  setText: (text: string) => void;
  setShowMeasurements: (show: boolean) => void;
  setUnitSystem: (system: UnitSystem) => void;
  undo: () => void;
  redo: () => void;
  deleteSelected: () => void;
  clear: () => void;
  exportGeoJson: () => FeatureCollection;
  importGeoJson: (collection: FeatureCollection) => { added: number; rejected: number };
}

/** Wires a `DrawSession` and its label layer to React and to the viewer's map tool coordination. */
export function useDraw(widgetId: string, config: DrawWidgetConfig): DrawState {
  const map = useMap();
  const appConfig = useAppConfig();
  const { t, locale } = useWidgetTranslation();
  const defaultText = t('defaultText');
  // Read by the draw session, which outlives language changes.
  const defaultTextRef = useRef(defaultText);
  useEffect(() => {
    defaultTextRef.current = defaultText;
  }, [defaultText]);
  const font = appConfig.map.defaultFont;
  const session = useRef<DrawSession | null>(null);
  const labels = useRef<GeoJsonOverlay | null>(null);
  const [activeTool, setActiveTool] = useState<ActiveTool | null>(null);
  const [style, setStyleState] = useState<DrawStyle>(config.defaultStyle);
  const [text, setTextState] = useState(defaultText);
  const [selectedMode, setSelectedMode] = useState<string | null>(null);
  const [drawing, setDrawing] = useState<{
    shapes: GeoJSONStoreFeatures[];
    canUndo: boolean;
    canRedo: boolean;
  }>({
    shapes: [],
    canUndo: false,
    canRedo: false,
  });
  const [showMeasurements, setShowMeasurements] = useState(config.showMeasurements);
  const [unitSystem, setUnitSystem] = useState<UnitSystem>(config.defaultUnitSystem);
  const styleRef = useRef(style);

  const onRelease = useCallback(() => {
    session.current?.stop();
    setActiveTool(null);
  }, []);
  const mapTool = useMapTool(widgetId, onRelease, true);

  useEffect(() => {
    const halo = resolveThemeColor('--background', '#ffffff');
    const overlay = createGeoJsonOverlay(map, `draw-${widgetId}-labels`, [
      {
        id: 'labels',
        type: 'symbol',
        layout: {
          'text-field': ['get', 'label'],
          'text-size': ['get', 'size'],
          'text-font': [...font],
          'text-anchor': ['match', ['get', 'kind'], 'text', 'center', 'bottom'],
          'text-offset': ['match', ['get', 'kind'], 'text', ['literal', [0, 0]], ['literal', [0, -0.6]]],
          'text-allow-overlap': true,
          'text-ignore-placement': true,
        },
        paint: { 'text-color': ['get', 'color'], 'text-halo-color': halo, 'text-halo-width': 1.6 },
      },
    ]);
    labels.current = overlay;
    const created = new DrawSession({
      map,
      id: widgetId,
      colors: resolveDrawColors(),
      style: styleRef.current,
      defaultText: () => defaultTextRef.current,
      onChange: () =>
        setDrawing({ shapes: created.shapes(), canUndo: created.canUndo(), canRedo: created.canRedo() }),
      onSelect: (id) => {
        const feature = id === null ? undefined : created.selectedFeature();
        const mode = feature?.properties.mode;
        setSelectedMode(typeof mode === 'string' ? mode : null);
        if (feature) {
          // The style controls show (and then edit) the selected shape's style.
          const selectedStyle = shapeStyle(feature.properties, styleRef.current);
          styleRef.current = selectedStyle;
          setStyleState(selectedStyle);
          if (typeof feature.properties.text === 'string') setTextState(feature.properties.text);
        }
      },
    });
    session.current = created;
    return () => {
      created.destroy();
      overlay.remove();
      session.current = null;
      labels.current = null;
    };
  }, [map, widgetId, font]);

  // Redraw labels after every change.
  useEffect(() => {
    labels.current?.setData(
      drawLabels(drawing.shapes, { showMeasurements, unitSystem, locale, fallback: styleRef.current }),
    );
  }, [drawing, showMeasurements, unitSystem, locale]);

  const toggleTool = useCallback(
    (tool: ActiveTool) => {
      if (activeTool === tool) {
        mapTool.release();
        return;
      }
      mapTool.activate();
      session.current?.setTool(tool);
      setActiveTool(tool);
    },
    [activeTool, mapTool],
  );

  const setStyle = useCallback((patch: Partial<DrawStyle>) => {
    const next = { ...styleRef.current, ...patch };
    styleRef.current = next;
    setStyleState(next);
    session.current?.setStyle(next);
  }, []);

  const setText = useCallback((value: string) => {
    setTextState(value);
    session.current?.setText(value);
  }, []);

  return {
    activeTool,
    style,
    text,
    selectedMode,
    shapeCount: drawing.shapes.length,
    canUndo: drawing.canUndo,
    canRedo: drawing.canRedo,
    showMeasurements,
    unitSystem,
    toggleTool,
    stop: mapTool.release,
    setStyle,
    setText,
    setShowMeasurements,
    setUnitSystem,
    undo: () => session.current?.undo(),
    redo: () => session.current?.redo(),
    deleteSelected: () => session.current?.deleteSelected(),
    clear: () => session.current?.clear(),
    exportGeoJson: () => session.current?.toGeoJson() ?? { type: 'FeatureCollection', features: [] },
    importGeoJson: (collection) =>
      session.current?.importGeoJson(collection) ?? { added: 0, rejected: collection.features.length },
  };
}
