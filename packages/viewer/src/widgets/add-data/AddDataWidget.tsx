import type { AddDataWidgetConfig, Layer } from '@ignaciofagian/gisbuilder-config';
import { FileUpIcon, LinkIcon, LoaderCircleIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useMapController, useViewerContext } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { errorMessage } from '@/lib/async';
import { fitMapToBounds } from '@/lib/geometry';
import { AddedLayerList } from './AddedLayerList';
import {
  createArcGisLayer,
  createGeoJsonLayer,
  fetchGeoJson,
  layerBounds,
  type LayerFactoryContext,
} from './datasets';
import { FileDropZone } from './FileDropZone';
import { detectFileFormat, FILE_FORMATS, isArcGisLayerUrl, titleFromUrl } from './formats';
import { paletteColor } from './layer-style';
import { parseDataFile } from './parse-file';
import { UrlForm, type UrlSubmission } from './UrlForm';

const BYTES_PER_MB = 1024 * 1024;

export default function AddDataWidget({ config }: WidgetProps<AddDataWidgetConfig>) {
  const controller = useMapController();
  const { store } = useViewerContext();
  const { t, locale } = useWidgetTranslation();
  const [busy, setBusy] = useState(false);
  const colorCounter = useRef(store.getState().runtimeLayerIds.length);

  /** Ids and color for the next layer, read fresh so consecutive additions never clash. */
  const nextContext = useCallback((): LayerFactoryContext => {
    const colorIndex = colorCounter.current++;
    return {
      existingIds: store.getState().layerConfigs.map((layer) => layer.id),
      colorIndex,
      color: paletteColor(colorIndex),
      t,
    };
  }, [store, t]);

  const addAndZoom = useCallback(
    async (layer: Layer): Promise<void> => {
      await controller.layers.addLayer(layer);
      if (!config.zoomToData) return;
      try {
        const bounds = await layerBounds(layer);
        if (bounds) fitMapToBounds(controller.map, bounds);
      } catch {
        // Zooming is a convenience; the layer itself was added.
      }
    },
    [controller, config.zoomToData],
  );

  const addFiles = useCallback(
    async (files: readonly File[]): Promise<void> => {
      setBusy(true);
      try {
        for (const file of files) {
          try {
            const format = detectFileFormat(file.name, config.fileFormats);
            if (!format) {
              const accepted = config.fileFormats
                .map((candidate) => FILE_FORMATS[candidate].label)
                .join(', ');
              throw new Error(t('errors.unsupportedFileType', { formats: accepted }));
            }
            if (file.size > config.maxFileSizeMb * BYTES_PER_MB) {
              throw new Error(
                t('errors.fileTooLarge', { size: config.maxFileSizeMb.toLocaleString(locale) }),
              );
            }
            const datasets = await parseDataFile(file, format, t, locale);
            for (const dataset of datasets) {
              const layer = createGeoJsonLayer(dataset.title, dataset.collection, nextContext());
              await addAndZoom(layer);
              const count = dataset.collection.features.length;
              toast.success(t('toast.added', { title: layer.title }), {
                description: t('featureCount', { count, formatted: count.toLocaleString(locale) }),
              });
              dataset.warnings.forEach((warning) => toast.warning(layer.title, { description: warning }));
            }
          } catch (error) {
            toast.error(t('toast.addFileFailed', { name: file.name }), { description: errorMessage(error) });
          }
        }
      } finally {
        setBusy(false);
      }
    },
    [config.fileFormats, config.maxFileSizeMb, nextContext, addAndZoom, t, locale],
  );

  const addUrl = useCallback(
    async ({ url, type }: UrlSubmission): Promise<boolean> => {
      setBusy(true);
      try {
        const resolved = type === 'auto' ? (isArcGisLayerUrl(url) ? 'arcgis-feature' : 'geojson') : type;
        if (!config.urlTypes.includes(resolved)) throw new Error(t('errors.urlTypeNotAllowed'));
        const layer =
          resolved === 'arcgis-feature'
            ? await createArcGisLayer(url, { maxFeatures: config.maxFeatures }, nextContext())
            : createGeoJsonLayer(titleFromUrl(url), await fetchGeoJson(url, t), nextContext());
        await addAndZoom(layer);
        toast.success(t('toast.added', { title: layer.title }));
        return true;
      } catch (error) {
        toast.error(t('toast.addUrlFailed'), { description: errorMessage(error) });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [config.urlTypes, config.maxFeatures, nextContext, addAndZoom, t],
  );

  useMapFileDrop(config.fileFormats.length > 0 ? addFiles : null);

  const showFiles = config.fileFormats.length > 0;
  const showUrl = config.urlTypes.length > 0;
  const defaultTab = showFiles ? 'file' : 'url';

  return (
    <div className="space-y-5" aria-busy={busy}>
      {showFiles && showUrl ? (
        <Tabs defaultValue={defaultTab} className="gap-4">
          <TabsList className="w-full">
            <TabsTrigger value="file">
              <FileUpIcon /> {t('tabs.file')}
            </TabsTrigger>
            <TabsTrigger value="url">
              <LinkIcon /> {t('tabs.url')}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="file">
            <FileDropZone config={config} busy={busy} onFiles={addFiles} />
          </TabsContent>
          <TabsContent value="url">
            <UrlForm types={config.urlTypes} busy={busy} onSubmit={addUrl} />
          </TabsContent>
        </Tabs>
      ) : showFiles ? (
        <FileDropZone config={config} busy={busy} onFiles={addFiles} />
      ) : showUrl ? (
        <UrlForm types={config.urlTypes} busy={busy} onSubmit={addUrl} />
      ) : (
        <p className="text-sm text-muted-foreground">{t('disabled')}</p>
      )}

      {busy && (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <LoaderCircleIcon className="size-3.5 animate-spin" aria-hidden="true" />
          {t('reading')}
        </p>
      )}

      <AddedLayerList />
    </div>
  );
}

/** Also accepts files dropped directly on the map while the widget is mounted. */
function useMapFileDrop(onFiles: ((files: File[]) => void) | null): void {
  const map = useMapController().map;
  useEffect(() => {
    if (!onFiles) return;
    const container = map.getContainer();
    const hasFiles = (event: DragEvent): boolean => event.dataTransfer?.types.includes('Files') ?? false;
    const onDragOver = (event: DragEvent): void => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };
    const onDrop = (event: DragEvent): void => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      const files = [...(event.dataTransfer?.files ?? [])];
      if (files.length > 0) onFiles(files);
    };
    container.addEventListener('dragover', onDragOver);
    container.addEventListener('drop', onDrop);
    return () => {
      container.removeEventListener('dragover', onDragOver);
      container.removeEventListener('drop', onDrop);
    };
  }, [map, onFiles]);
}
