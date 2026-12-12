import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Bootstrap } from '@/app/Bootstrap';
import { createDefaultLayerAdapterRegistry } from '@/core/layers/adapters';
import { setupMapLibre } from '@/core/map/setup-maplibre';
import { EmbeddedViewer, isPreviewMode } from '@/embed';
import { createDefaultLayoutThemeRegistry } from '@/themes';
import { createDefaultWidgetRegistry } from '@/widgets';
import '~/preview.css';

// The real viewer: the live preview (`?mode=builder`, fed through postMessage)
// or, for "Launch", the regular app loading `?config=`.
const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

setupMapLibre();
const registries = {
  widgets: createDefaultWidgetRegistry(),
  layerAdapters: createDefaultLayerAdapterRegistry(),
  layoutThemes: createDefaultLayoutThemeRegistry(),
};

createRoot(rootElement).render(
  <StrictMode>
    {isPreviewMode() ? <EmbeddedViewer {...registries} /> : <Bootstrap {...registries} />}
  </StrictMode>,
);
