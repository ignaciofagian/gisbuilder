import { httpFetch } from '@/core/auth/network';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { RendererImage } from './esri-renderer-style';

interface DecodedImage {
  element: HTMLImageElement;
  pixelRatio: number;
}

async function decode(definition: RendererImage, signal: AbortSignal): Promise<DecodedImage> {
  let objectUrl: string | undefined;
  let src = definition.url;
  if (!src.startsWith('data:')) {
    // Remote pictures go through the network interceptor (proxy, tokens).
    const response = await httpFetch(src, { signal });
    if (!response.ok) throw new Error(`Could not load ${src} (HTTP ${response.status})`);
    objectUrl = URL.createObjectURL(await response.blob());
    src = objectUrl;
  }
  try {
    const element = new Image();
    element.src = src;
    await element.decode();
    const pixelRatio =
      definition.pixelRatio ??
      (definition.width && element.naturalWidth ? element.naturalWidth / definition.width : 1);
    return { element, pixelRatio };
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Adds the pictures a layer's style refers to (icons, fill patterns) and
 * keeps them on the map: a basemap switch replaces the style and drops them,
 * so they are added again when MapLibre reports them missing. Pictures that
 * fail to load are skipped. Returns a function that removes them.
 */
export async function addMapImages(
  map: MapLibreMap,
  images: readonly RendererImage[],
  signal: AbortSignal,
): Promise<() => void> {
  const decoded = new Map<string, DecodedImage>();
  await Promise.all(
    images.map(async (definition) => {
      try {
        decoded.set(definition.id, await decode(definition, signal));
      } catch (error) {
        if (!signal.aborted) console.warn(`Symbol picture "${definition.id}" could not be loaded.`, error);
      }
    }),
  );
  const add = (id: string): void => {
    const image = decoded.get(id);
    if (image && !map.hasImage(id)) map.addImage(id, image.element, { pixelRatio: image.pixelRatio });
  };
  for (const id of decoded.keys()) add(id);

  const onMissing = (event: { id: string }): void => add(event.id);
  map.on('styleimagemissing', onMissing);
  return () => {
    map.off('styleimagemissing', onMissing);
    for (const id of decoded.keys()) if (map.hasImage(id)) map.removeImage(id);
  };
}
