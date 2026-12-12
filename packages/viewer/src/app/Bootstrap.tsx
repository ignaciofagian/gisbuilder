import type { AppConfig } from '@ignaciofagian/gisbuilder-config';
import { useEffect, useState } from 'react';
import {
  applyDocumentLocale,
  configureViewerI18n,
  createViewerI18n,
  initialLocale,
  ViewerI18nProvider,
} from '@/core/i18n';
import type { LayerAdapterRegistry } from '@/core/layers/registry';
import type { WidgetRegistry } from '@/core/widgets/registry';
import { errorMessage } from '@/lib/async';
import type { LayoutThemeRegistry } from '@/themes/registry';
import { ConfigLoadError, loadAppConfig, resolveConfigUrl } from './load-config';
import { ConfigErrorScreen, LoadingScreen } from './status-screens';
import { ViewerApp } from './ViewerApp';

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string; issues: readonly string[] }
  | { status: 'ready'; config: AppConfig };

export interface BootstrapProps {
  widgets: WidgetRegistry;
  layerAdapters: LayerAdapterRegistry;
  layoutThemes: LayoutThemeRegistry;
  /**
   * Where the app config comes from. By default `./app.json`, or the
   * same-origin `?config=` URL of the page.
   */
  loadConfig?: (signal: AbortSignal) => Promise<AppConfig>;
  /**
   * Open the map at the view in the page URL (`?center=&zoom=`, `?extent=`...)
   * when there is one (default). Off when the viewer is embedded in a page
   * whose URL belongs to someone else.
   */
  urlView?: boolean;
}

const loadPageConfig = (signal: AbortSignal): Promise<AppConfig> =>
  loadAppConfig(resolveConfigUrl(window.location), signal);

/** Loads and validates the app config, then renders the viewer. */
export function Bootstrap({
  widgets,
  layerAdapters,
  layoutThemes,
  loadConfig = loadPageConfig,
  urlView = true,
}: BootstrapProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  // UI language before the config is known (URL, browser); refined once it is loaded.
  const [i18n] = useState(() => createViewerI18n(initialLocale()));

  useEffect(() => {
    applyDocumentLocale(i18n.language);
    const controller = new AbortController();
    const load = async (): Promise<void> => {
      try {
        const config = await loadConfig(controller.signal);
        await configureViewerI18n(i18n, config, widgets);
        if (controller.signal.aborted) return;
        applyDocumentLocale(i18n.language);
        document.title = config.app.title;
        setState({ status: 'ready', config });
      } catch (error) {
        if (controller.signal.aborted) return;
        setState({
          status: 'error',
          message: errorMessage(error),
          issues: error instanceof ConfigLoadError ? error.issues : [],
        });
      }
    };
    void load();
    return () => controller.abort();
  }, [i18n, widgets, loadConfig]);

  return (
    <ViewerI18nProvider i18n={i18n}>
      {state.status === 'loading' && <LoadingScreen />}
      {state.status === 'error' && <ConfigErrorScreen message={state.message} issues={state.issues} />}
      {state.status === 'ready' && (
        <ViewerApp
          config={state.config}
          widgets={widgets}
          layerAdapters={layerAdapters}
          layoutThemes={layoutThemes}
          urlView={urlView}
        />
      )}
    </ViewerI18nProvider>
  );
}
