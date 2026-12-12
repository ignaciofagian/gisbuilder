import { parseAppConfig, type AppConfig } from '@ignaciofagian/gisbuilder-config';
import {
  PREVIEW_PROTOCOL_VERSION,
  parseBuilderMessage,
  previewMessage,
  type BuilderToPreviewMessage,
  type PreviewInteraction,
  type PreviewToBuilderMessage,
} from '@ignaciofagian/gisbuilder-config/preview';
import type { CameraOptions } from 'maplibre-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LoadingScreen } from '@/app/status-screens';
import { ViewerApp, type ViewerEngine } from '@/app/ViewerApp';
import {
  applyDocumentLocale,
  configureViewerI18n,
  createViewerI18n,
  initialLocale,
  ViewerI18nProvider,
} from '@/core/i18n';
import type { LayerAdapterRegistry } from '@/core/layers/registry';
import type { WidgetRegistry } from '@/core/widgets/registry';
import type { LayoutThemeRegistry } from '@/themes/registry';
import { PREVIEW_STYLES } from './preview-styles';

export interface EmbeddedViewerProps {
  widgets: WidgetRegistry;
  layerAdapters: LayerAdapterRegistry;
  layoutThemes: LayoutThemeRegistry;
}

interface PreviewState {
  config: AppConfig;
  mapRevision: number;
}

function post(message: PreviewToBuilderMessage): void {
  window.parent.postMessage(message, window.location.origin);
}

/**
 * The viewer running as the app builder's live preview (`?mode=builder`).
 * Instead of loading `app.json`, it receives the config from the builder
 * (same origin only) and reports widget clicks and the camera back.
 */
export function EmbeddedViewer({ widgets, layerAdapters, layoutThemes }: EmbeddedViewerProps) {
  const [state, setState] = useState<PreviewState | null>(null);
  const [interaction, setInteraction] = useState<PreviewInteraction>('edit');
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const engineRef = useRef<ViewerEngine | null>(null);
  const configRef = useRef<AppConfig | null>(null);
  const cameraRef = useRef<CameraOptions | null>(null);
  const detachCameraRef = useRef<(() => void) | null>(null);
  const [i18n] = useState(() => createViewerI18n(initialLocale()));
  const i18nRequestRef = useRef(0);

  const openWidget = useCallback((widgetId: string): void => {
    const store = engineRef.current?.store;
    const widget = configRef.current?.widgets.find((candidate) => candidate.id === widgetId);
    if (!store || !widget) return;
    const actions = store.getState();
    if (widget.placement.type === 'panel') actions.openPanel(widgetId, { exclusive: true });
    if (widget.placement.type === 'map-button') actions.setOpenMapButton(widgetId);
    if (widget.placement.type === 'dock') {
      actions.setActiveDock(widgetId);
      actions.setDockOpen(true);
    }
  }, []);

  // Messages from the builder.
  useEffect(() => {
    const handle = (message: BuilderToPreviewMessage): void => {
      switch (message.type) {
        case 'config/set': {
          const result = parseAppConfig(message.config);
          if (!result.success) {
            post(
              previewMessage({ type: 'config/applied', revision: message.revision, issues: result.issues }),
            );
            return;
          }
          const config = result.data;
          const { mapRevision } = message;
          configRef.current = config;
          document.title = config.app.title;
          // Locale, text overrides and widget translations first, so the UI renders translated.
          const request = ++i18nRequestRef.current;
          void configureViewerI18n(i18n, config, widgets).then(() => {
            if (request !== i18nRequestRef.current) return;
            applyDocumentLocale(i18n.language);
            setState({ config, mapRevision });
          });
          post(previewMessage({ type: 'config/applied', revision: message.revision, issues: [] }));
          return;
        }
        case 'interaction/set':
          setInteraction(message.interaction);
          return;
        case 'widget/highlight':
          setHighlightId(message.widgetId);
          return;
        case 'widget/open':
          openWidget(message.widgetId);
          return;
        case 'view/get': {
          const map = engineRef.current?.controller.map;
          if (!map) return;
          const center = map.getCenter();
          const bounds = map.getBounds();
          post(
            previewMessage({
              type: 'view',
              requestId: message.requestId,
              view: {
                center: [center.lng, center.lat],
                zoom: map.getZoom(),
                bearing: map.getBearing(),
                pitch: map.getPitch(),
                bounds: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()],
              },
            }),
          );
          return;
        }
        case 'view/reset':
          engineRef.current?.controller.goHome();
          return;
      }
    };
    const onMessage = (event: MessageEvent): void => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const message = parseBuilderMessage(event.data);
      if (message) handle(message);
    };
    window.addEventListener('message', onMessage);
    post(previewMessage({ type: 'ready', protocolVersion: PREVIEW_PROTOCOL_VERSION }));
    return () => window.removeEventListener('message', onMessage);
  }, [openWidget, i18n, widgets]);

  // Keeps the camera across map rebuilds (a layer or basemap change remounts the viewer).
  const onEngineChange = useCallback((engine: ViewerEngine | null): void => {
    detachCameraRef.current?.();
    detachCameraRef.current = null;
    engineRef.current = engine;
    if (!engine) return;
    const { map } = engine.controller;
    if (cameraRef.current) map.jumpTo(cameraRef.current);
    const remember = (): void => {
      cameraRef.current = {
        center: map.getCenter(),
        zoom: map.getZoom(),
        bearing: map.getBearing(),
        pitch: map.getPitch(),
      };
    };
    map.on('moveend', remember);
    detachCameraRef.current = () => map.off('moveend', remember);
  }, []);

  // `edit` interaction: clicking a widget launcher or control also selects it in the builder.
  // The click still reaches the app, so the preview stays usable.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.previewInteraction = interaction;
    if (interaction !== 'edit') return;
    const onClick = (event: MouseEvent): void => {
      const target =
        event.target instanceof Element ? event.target.closest<HTMLElement>('[data-widget-id]') : null;
      const widgetId = target?.dataset.widgetId;
      if (!widgetId) return;
      post(previewMessage({ type: 'widget/clicked', widgetId }));
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [interaction]);

  // Outline of the widget selected in the builder. Re-applied after every config change (the DOM may change).
  useEffect(() => {
    if (!highlightId) return;
    const marked = [
      ...document.querySelectorAll<HTMLElement>(`[data-widget-id="${CSS.escape(highlightId)}"]`),
    ];
    marked.forEach((element) => element.setAttribute('data-preview-highlight', ''));
    return () => marked.forEach((element) => element.removeAttribute('data-preview-highlight'));
  }, [highlightId, state]);

  return (
    <ViewerI18nProvider i18n={i18n}>
      <style>{PREVIEW_STYLES}</style>
      {state ? (
        <ViewerApp
          colorModeChoice={false}
          urlView={false}
          key={state.mapRevision}
          config={state.config}
          widgets={widgets}
          layerAdapters={layerAdapters}
          layoutThemes={layoutThemes}
          onEngineChange={onEngineChange}
        />
      ) : (
        <LoadingScreen reason="waitingForBuilder" />
      )}
    </ViewerI18nProvider>
  );
}
