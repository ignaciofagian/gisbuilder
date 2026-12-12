import type { Layer, QueryDefinition, QueryWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { ArrowLeftIcon, ChevronRightIcon, EraserIcon, TextSearchIcon, TriangleAlertIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useLayers, useMap, useViewerContext } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import type { FieldInfo } from '@/lib/arcgis-rest';
import { errorMessage, isAbortError } from '@/lib/async';
import { boundsOf, fitMapToBounds, type BoundingBox } from '@/lib/geometry';
import { queryLayerFeatures, toDisplayFields, type SpatialConstraint } from '@/lib/layer-features';
import { useHighlightOverlay } from '@/lib/use-highlight-overlay';
import {
  defaultParameterInputs,
  renderWhereTemplate,
  type ParameterInput,
  type ParameterInputs,
} from '@/lib/where-template';
import { exportFeaturesCsv } from '@/lib/feature-csv';
import { QueryForm, type SpatialChoice } from './QueryForm';
import { QueryResults } from './QueryResults';
import { toResultItems, type ResultItem } from './result-items';
import { useAreaSketch } from './use-area-sketch';

interface ResultSet {
  queryId: string;
  items: ResultItem[];
  fields: FieldInfo[] | undefined;
  truncated: boolean;
}

function mapExtent(bounds: {
  getWest(): number;
  getSouth(): number;
  getEast(): number;
  getNorth(): number;
}): BoundingBox {
  return [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
}

export default function QueryWidget({ config, instance }: WidgetProps<QueryWidgetConfig>) {
  const map = useMap();
  const { t, locale } = useWidgetTranslation();
  const layers = useLayers();
  const { store } = useViewerContext();

  const [activeId, setActiveId] = useState<string | null>(
    config.queries.length === 1 ? (config.queries[0]?.id ?? null) : null,
  );
  const [inputs, setInputs] = useState<Record<string, ParameterInputs>>(() =>
    Object.fromEntries(config.queries.map((query) => [query.id, defaultParameterInputs(query.parameters)])),
  );
  const [spatial, setSpatial] = useState<Record<string, SpatialChoice>>({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalid, setInvalid] = useState<string[]>([]);
  const [results, setResults] = useState<ResultSet | null>(null);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);

  const sketch = useAreaSketch(instance.id);
  const resultLayer = useHighlightOverlay({
    id: `query-${instance.id}-results`,
    ...(config.highlightColor ? { color: config.highlightColor } : {}),
    fillOpacity: config.fillOpacity,
  });
  const focusLayer = useHighlightOverlay({
    id: `query-${instance.id}-focus`,
    ...(config.highlightColor ? { color: config.highlightColor } : {}),
    fillOpacity: Math.min(1, config.fillOpacity + 0.3),
    width: 5,
    pointRadius: 11,
  });

  const query = config.queries.find((candidate) => candidate.id === activeId) ?? null;
  const layerOf = (definition: QueryDefinition): Layer | undefined =>
    layers.find((layer) => layer.id === definition.layerId);

  const clearResults = useCallback(() => {
    request.current?.abort();
    setResults(null);
    setFocusedKey(null);
    resultLayer.show([]);
    focusLayer.show([]);
  }, [resultLayer, focusLayer]);

  useEffect(() => {
    if (config.keepResultsOnClose) return;
    return store.subscribe((state, previous) => {
      if (previous.openPanelIds.includes(instance.id) && !state.openPanelIds.includes(instance.id))
        clearResults();
    });
  }, [store, instance.id, config.keepResultsOnClose, clearResults]);
  useEffect(() => () => request.current?.abort(), []);

  const zoomTo = useCallback(
    (box: BoundingBox | null) => {
      if (box)
        fitMapToBounds(map, box, { pointZoom: config.pointZoom, maxZoom: Math.max(config.pointZoom, 17) });
    },
    [map, config.pointZoom],
  );

  const run = async (definition: QueryDefinition, layer: Layer): Promise<void> => {
    const rendered = renderWhereTemplate(
      definition.where,
      definition.parameters,
      inputs[definition.id] ?? {},
    );
    if (!rendered.ok) {
      setInvalid([...rendered.missing, ...rendered.invalid]);
      setError(rendered.missing.length > 0 ? t('errors.missingValues') : t('errors.invalidValues'));
      return;
    }
    const choice = spatial[definition.id] ?? 'anywhere';
    let constraint: SpatialConstraint | undefined;
    if (choice === 'extent') constraint = { type: 'extent', bbox: mapExtent(map.getBounds()) };
    if (choice === 'shape' && sketch.area) constraint = { type: 'polygon', polygon: sketch.area };

    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setInvalid([]);
    setError(null);
    setRunning(true);
    try {
      const result = await queryLayerFeatures(
        { layer, ...(definition.sublayer !== undefined ? { sublayer: definition.sublayer } : {}) },
        {
          where: rendered.where,
          outFields: definition.outFields,
          maxFeatures: definition.maxResults,
          ...(constraint ? { spatial: constraint } : {}),
        },
        controller.signal,
      );
      const items = toResultItems(result.features, {
        titleTemplate: definition.resultTitle,
        detailFields: definition.resultFields,
        fields: toDisplayFields(result.fields),
        locale,
        untitled: (position) => t('untitledFeature', { position }),
      });
      setResults({ queryId: definition.id, items, fields: result.fields, truncated: result.truncated });
      setFocusedKey(null);
      resultLayer.show(result.features);
      focusLayer.show([]);
      sketch.stop();
      if (config.zoomToResults && result.features.length > 0) {
        zoomTo(boundsOf({ type: 'FeatureCollection', features: result.features }));
      }
    } catch (caught) {
      if (!isAbortError(caught)) setError(t('errors.queryFailed', { message: errorMessage(caught) }));
    } finally {
      if (request.current === controller) setRunning(false);
    }
  };

  const focus = (item: ResultItem): void => {
    setFocusedKey(item.key);
    focusLayer.show([item.feature]);
    zoomTo(item.bounds);
  };

  const backToList = (): void => {
    clearResults();
    sketch.clear();
    sketch.stop();
    setError(null);
    setInvalid([]);
    setActiveId(null);
  };

  // --- Results ---
  const resultQuery = results
    ? config.queries.find((candidate) => candidate.id === results.queryId)
    : undefined;
  if (results && resultQuery) {
    return (
      <div className="space-y-3">
        <Header
          title={resultQuery.title}
          onBack={() => {
            clearResults();
            setActiveId(resultQuery.id);
          }}
          backLabel={t('backToQuery')}
        >
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('clearResults')}
            title={t('clearResults')}
            onClick={backToList}
          >
            <EraserIcon />
          </Button>
        </Header>
        <QueryResults
          items={results.items}
          truncated={results.truncated}
          focusedKey={focusedKey}
          onFocus={focus}
          onZoomToAll={() =>
            zoomTo(
              boundsOf({ type: 'FeatureCollection', features: results.items.map((item) => item.feature) }),
            )
          }
          onExport={
            config.exportCsv
              ? () =>
                  exportFeaturesCsv(
                    results.items.map((item) => item.feature),
                    results.fields,
                    `${resultQuery.id}.csv`,
                  )
              : null
          }
        />
      </div>
    );
  }

  // --- Form ---
  if (query) {
    const layer = layerOf(query);
    return (
      <div className="space-y-4">
        {config.queries.length > 1 ? (
          <Header title={query.title} onBack={backToList} backLabel={t('allQueries')} />
        ) : (
          <h3 className="text-sm font-semibold">{query.title}</h3>
        )}
        {layer ? (
          <QueryForm
            query={query}
            layer={layer}
            inputs={inputs[query.id] ?? {}}
            onInputChange={(name: string, input: ParameterInput) =>
              setInputs((current) => ({ ...current, [query.id]: { ...current[query.id], [name]: input } }))
            }
            spatial={spatial[query.id] ?? 'anywhere'}
            onSpatialChange={(choice) => {
              setSpatial((current) => ({ ...current, [query.id]: choice }));
              if (choice !== 'shape') {
                sketch.stop();
                sketch.clear();
              }
            }}
            sketch={sketch}
            running={running}
            invalid={invalid}
            error={error}
            onRun={() => void run(query, layer)}
          />
        ) : (
          <MissingLayer layerId={query.layerId} />
        )}
      </div>
    );
  }

  // --- Query list ---
  return (
    <ul className="space-y-2" aria-label={t('queries')}>
      {config.queries.map((definition) => {
        const layer = layerOf(definition);
        return (
          <li key={definition.id}>
            <button
              type="button"
              onClick={() => setActiveId(definition.id)}
              className="group flex w-full items-center gap-3 rounded-xl border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"
                aria-hidden="true"
              >
                <TextSearchIcon className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">{definition.title}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {definition.description ?? layer?.title ?? definition.layerId}
                </span>
              </span>
              <ChevronRightIcon
                className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Header({
  title,
  onBack,
  backLabel,
  children,
}: {
  title: string;
  onBack: () => void;
  backLabel: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button variant="ghost" size="icon-sm" aria-label={backLabel} title={backLabel} onClick={onBack}>
        <ArrowLeftIcon />
      </Button>
      <h3 className="mr-auto min-w-0 truncate text-sm font-semibold">{title}</h3>
      {children}
    </div>
  );
}

function MissingLayer({ layerId }: { layerId: string }) {
  const { t } = useWidgetTranslation();
  return (
    <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {t('missingLayer', { layerId })}
    </p>
  );
}
