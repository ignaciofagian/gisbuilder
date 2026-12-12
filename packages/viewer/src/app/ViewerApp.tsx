import type { AppConfig } from '@ignaciofagian/gisbuilder-config';
import { useEffect, useMemo, useState } from 'react';
import { ColorModeMenu } from '@/components/color-mode-menu';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { colorModeChoice, useColorModeChoice } from '@/core/color-mode';
import { MapControllerContext, ViewerContext, type ViewerContextValue } from '@/core/context';
import { useCoreTranslation, useI18nInstance } from '@/core/i18n';
import type { LayerAdapterRegistry } from '@/core/layers/registry';
import type { MapController } from '@/core/map/map-controller';
import { createViewerStore, type ViewerStore } from '@/core/store/viewer-store';
import type { WidgetRegistry } from '@/core/widgets/registry';
import { resolveWidgets } from '@/core/widgets/resolve';
import { preloadComponent } from '@/core/widgets/lazy-widget';
import { WidgetHost } from '@/core/widgets/WidgetHost';
import type { LayoutThemeRegistry } from '@/themes/registry';
import { resolveLayoutTheme } from '@/themes/resolve-theme';
import { MapCornerControls } from './MapCornerControls';
import { MapView } from './MapView';
import { applyTheme } from './theme';
import { useLayoutSlots } from './use-layout-slots';

export interface ViewerAppProps {
  config: AppConfig;
  widgets: WidgetRegistry;
  layerAdapters: LayerAdapterRegistry;
  layoutThemes: LayoutThemeRegistry;
  /** Called when the map engine becomes ready (and with `null` when it goes away). Used by the builder preview. */
  onEngineChange?: (engine: ViewerEngine | null) => void;
  /**
   * Let people switch between light, dark and system color modes from the
   * app (default). Their choice is kept in the browser and overrides
   * `theme.mode`. The builder preview turns it off to show the configured mode.
   */
  colorModeChoice?: boolean;
  /**
   * Open the map at the view in the page URL (`?center=&zoom=`, `?extent=`...)
   * when there is one (default). Off when the viewer is embedded in a page
   * whose URL belongs to someone else.
   */
  urlView?: boolean;
}

/** Handles to drive a running viewer from outside React (e.g. the builder preview). */
export interface ViewerEngine {
  controller: MapController;
  store: ViewerStore;
}

/**
 * Application shell: providers, widget resolution and the map engine. The page
 * layout is delegated to the layout theme picked from `layout.theme` (or the
 * `?layoutTheme=` override); `overlay` widgets and toasts render at the root
 * whatever the theme.
 */
export function ViewerApp({
  config,
  widgets,
  layerAdapters,
  layoutThemes,
  onEngineChange,
  colorModeChoice: allowColorModeChoice = true,
  urlView = true,
}: ViewerAppProps) {
  const { t } = useCoreTranslation();
  const [modeChoice] = useState(() => colorModeChoice(`gisbuilder.color-mode:${window.location.pathname}`));
  const chosenMode = useColorModeChoice(modeChoice);
  const mode = (allowColorModeChoice && chosenMode) || config.theme.mode;
  const [store] = useState(() => createViewerStore(config));
  const [controller, setController] = useState<MapController | null>(null);
  const { theme, warnings } = useMemo(
    () => resolveLayoutTheme(layoutThemes, config.layout.theme, window.location.search),
    [layoutThemes, config.layout.theme],
  );

  const context = useMemo<ViewerContextValue>(
    () => ({ config, store, widgets, layerAdapters }),
    [config, store, widgets, layerAdapters],
  );
  // Widget titles are translated: re-resolve when the locale or the text overrides change.
  const i18n = useI18nInstance();
  const locale = i18n.language;
  const resolved = useMemo(
    () => resolveWidgets(config.widgets, widgets, i18n),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `locale` and `config.i18n` change the translated titles.
    [config.widgets, widgets, i18n, locale, config.i18n],
  );

  useEffect(() => applyTheme({ ...config.theme, mode }), [config.theme, mode]);
  const appActions = allowColorModeChoice ? (
    <ColorModeMenu
      mode={mode}
      onChange={modeChoice.set}
      label={t('colorMode.label')}
      names={{ light: t('colorMode.light'), dark: t('colorMode.dark'), system: t('colorMode.system') }}
    />
  ) : null;
  useEffect(() => {
    if (!onEngineChange) return;
    onEngineChange(controller ? { controller, store } : null);
  }, [controller, store, onEngineChange]);
  useEffect(() => warnings.forEach((warning) => console.warn(warning)), [warnings]);
  // Fetch widget code while the map starts. Widgets on screen from the start
  // come first; panels load when the browser is idle, so they open at once.
  useEffect(() => {
    const ok = resolved.flatMap((widget) => (widget.status === 'ok' ? [widget] : []));
    const onScreen = (type: string) => type === 'map-control' || type === 'overlay' || type === 'dock';
    for (const widget of ok)
      if (onScreen(widget.instance.placement.type)) preloadComponent(widget.definition.component);
    const rest = () => ok.forEach((widget) => preloadComponent(widget.definition.component));
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = window.setTimeout(rest, 2000);
      return () => window.clearTimeout(timer);
    }
    const handle = window.requestIdleCallback(rest, { timeout: 5000 });
    return () => window.cancelIdleCallback(handle);
  }, [resolved]);
  useEffect(() => {
    for (const widget of resolved) {
      if (widget.status === 'error') console.error(`Widget "${widget.instance.id}": ${widget.error}`);
    }
  }, [resolved]);

  const map = useMemo(
    () => (
      <>
        <MapView onReady={setController} ignoreUrlView={!urlView} />
        {controller && <MapCornerControls widgets={resolved} />}
      </>
    ),
    [controller, resolved, urlView],
  );
  const slots = useLayoutSlots({
    config,
    store,
    theme,
    widgets: resolved,
    map,
    mapReady: controller !== null,
    appActions,
  });
  const Layout = theme.component;

  return (
    <ViewerContext.Provider value={context}>
      <MapControllerContext.Provider value={controller}>
        <TooltipProvider delayDuration={300}>
          <div className="h-full" data-layout-theme={theme.id}>
            <Layout slots={slots} />
          </div>
          {controller &&
            slots.widgets.overlay.map((widget) => <WidgetHost key={widget.instance.id} widget={widget} />)}
          <Toaster theme={config.theme.mode} position="top-center" />
        </TooltipProvider>
      </MapControllerContext.Provider>
    </ViewerContext.Provider>
  );
}
