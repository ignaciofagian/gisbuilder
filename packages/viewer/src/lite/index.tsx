/**
 * GisBuilder Lite: the viewer as one script for plain HTML pages.
 *
 *   <script type="module" src="https://cdn.example/gisbuilder.js"></script>
 *   <gisbuilder-app src="./app.json"></gisbuilder-app>
 *
 * The script loads its stylesheet and MapLibre's worker from next to itself,
 * so it works from a CDN as well as from a folder of the site. Widgets are
 * downloaded the first time they are opened.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Bootstrap } from '@/app/Bootstrap';
import { createDefaultLayerAdapterRegistry } from '@/core/layers/adapters';
import { createDefaultLayoutThemeRegistry } from '@/themes';
import { createDefaultWidgetRegistry } from '@/widgets';
import '@/styles/index.css';
import { configLoader, elementConfigSource, type ConfigSource } from './config-source';
import { loadStylesheet, setupWorker } from './resources';

export type { ConfigSource } from './config-source';

export interface MountOptions {
  /** The app config: a URL (relative to the page) or the config object. Defaults to `./app.json`. */
  config?: ConfigSource;
}

export interface ViewerHandle {
  /** Removes the viewer and frees the map. */
  unmount(): void;
}

/** Renders a GisBuilder app into `element`, which it fills. */
export function mount(element: HTMLElement, options: MountOptions = {}): ViewerHandle {
  loadStylesheet();
  setupWorker();
  const container = document.createElement('div');
  container.className = 'gisbuilder-root';
  element.append(container);
  const root = createRoot(container);
  root.render(
    <StrictMode>
      <Bootstrap
        widgets={createDefaultWidgetRegistry()}
        layerAdapters={createDefaultLayerAdapterRegistry()}
        layoutThemes={createDefaultLayoutThemeRegistry()}
        loadConfig={configLoader(options.config ?? './app.json')}
        // The host page's own query string (?zoom=...) is not meant for the map.
        urlView={false}
      />
    </StrictMode>,
  );
  return {
    unmount() {
      root.unmount();
      container.remove();
    },
  };
}

/** `<gisbuilder-app src="app.json">`, or with the config inline in a JSON script child. */
export class GisBuilderAppElement extends HTMLElement {
  private handle: ViewerHandle | undefined;

  connectedCallback(): void {
    if (this.handle) return;
    this.handle = mount(this, { config: elementConfigSource(this) });
  }

  disconnectedCallback(): void {
    this.handle?.unmount();
    this.handle = undefined;
  }
}

if (!customElements.get('gisbuilder-app')) customElements.define('gisbuilder-app', GisBuilderAppElement);
