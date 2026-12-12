import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Bootstrap } from '@/app/Bootstrap';
import { createDefaultLayerAdapterRegistry } from '@/core/layers/adapters';
import { setupMapLibre } from '@/core/map/setup-maplibre';
import { EmbeddedViewer, isPreviewMode } from '@/embed';
import { createDefaultLayoutThemeRegistry } from '@/themes';
import { createDefaultWidgetRegistry } from '@/widgets';
import '@/styles/index.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Missing #root element');

setupMapLibre();
const widgets = createDefaultWidgetRegistry();
const layerAdapters = createDefaultLayerAdapterRegistry();
const layoutThemes = createDefaultLayoutThemeRegistry();

createRoot(rootElement).render(
  <StrictMode>
    {isPreviewMode() ? (
      <EmbeddedViewer widgets={widgets} layerAdapters={layerAdapters} layoutThemes={layoutThemes} />
    ) : (
      <Bootstrap widgets={widgets} layerAdapters={layerAdapters} layoutThemes={layoutThemes} />
    )}
  </StrictMode>,
);
