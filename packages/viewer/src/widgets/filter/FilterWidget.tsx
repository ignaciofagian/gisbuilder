import type { FilterDefinition, FilterWidgetConfig, Layer } from '@ignaciofagian/gisbuilder-config';
import { CheckIcon, FunnelXIcon, TriangleAlertIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { WhereParameterFields } from '@/components/where-parameter-fields';
import { useLayers, useMapController, useViewerContext } from '@/core/context';
import { useWidgetTranslation, type Translate } from '@/core/i18n';
import type { LayerManager } from '@/core/layers/layer-manager';
import type { WidgetProps } from '@/core/widgets/types';
import { errorMessage } from '@/lib/async';
import { createListOptionsLoader } from '@/lib/layer-features';
import { cn } from '@/lib/utils';
import { defaultParameterInputs, renderWhereTemplate, type ParameterInputs } from '@/lib/where-template';
import { buildLayerFilters } from './layer-filters';

/**
 * Why a filter cannot be applied with these inputs (missing values, SQL the
 * layer cannot evaluate...), or `null` when it can.
 */
function filterProblem(
  layers: LayerManager,
  definition: FilterDefinition,
  inputs: ParameterInputs,
  t: Translate,
): string | null {
  const rendered = renderWhereTemplate(definition.where, definition.parameters, inputs);
  if (!rendered.ok)
    return rendered.missing.length > 0 ? t('problems.missingValues') : t('problems.invalidValues');
  try {
    layers.assertLayerFilter(
      definition.layerId,
      definition.sublayer === undefined
        ? { where: rendered.where }
        : { sublayerWhere: { [String(definition.sublayer)]: rendered.where } },
    );
    return null;
  } catch (error) {
    return errorMessage(error);
  }
}

export default function FilterWidget({ config, instance }: WidgetProps<FilterWidgetConfig>) {
  const controller = useMapController();
  const layers = useLayers();
  const { store } = useViewerContext();
  const { t, locale } = useWidgetTranslation();
  const owner = `filter:${instance.id}`;

  const [defaults] = useState<Record<string, ParameterInputs>>(() =>
    Object.fromEntries(
      config.filters.map((definition) => [definition.id, defaultParameterInputs(definition.parameters)]),
    ),
  );
  const [inputs, setInputs] = useState(defaults);
  /** Inputs each active filter was applied with. Inactive filters have no entry. */
  const [applied, setApplied] = useState<Record<string, ParameterInputs>>(() =>
    Object.fromEntries(
      config.filters.flatMap((definition) => {
        const values = defaults[definition.id] ?? {};
        const startActive =
          definition.activeOnStart && filterProblem(controller.layers, definition, values, t) === null;
        return startActive ? [[definition.id, values] as const] : [];
      }),
    ),
  );
  const touchedLayers = useRef(new Set<string>());

  const build = useMemo(() => buildLayerFilters(config.filters, applied), [config.filters, applied]);

  // Push the combined filters to the layer manager; layers no longer filtered are reset.
  // Filters are checked before they are applied, so failures here mean the layer went away.
  useEffect(() => {
    for (const layerId of new Set([...touchedLayers.current, ...Object.keys(build.byLayer)])) {
      const filter = build.byLayer[layerId] ?? null;
      try {
        controller.layers.setLayerFilter(
          layerId,
          filter && (filter.where || filter.sublayerWhere) ? filter : null,
          owner,
        );
        touchedLayers.current.add(layerId);
      } catch (error) {
        console.warn(`[${instance.id}] Could not filter layer "${layerId}":`, errorMessage(error));
      }
    }
  }, [build, controller, owner, instance.id]);

  /** Activates (or updates) a filter, unless it cannot be applied. */
  const apply = (definition: FilterDefinition, values: ParameterInputs): void => {
    const problem = filterProblem(controller.layers, definition, values, t);
    if (problem) {
      toast.error(t('applyError', { title: definition.title }), { description: problem });
      return;
    }
    setApplied((current) => ({ ...current, [definition.id]: values }));
  };

  useEffect(() => {
    if (!config.clearOnClose) return;
    return store.subscribe((state, previous) => {
      if (previous.openPanelIds.includes(instance.id) && !state.openPanelIds.includes(instance.id))
        setApplied({});
    });
  }, [store, instance.id, config.clearOnClose]);

  // Remove this widget's filters when it goes away.
  useEffect(
    () => () => {
      for (const layerId of touchedLayers.current) {
        try {
          controller.layers.setLayerFilter(layerId, null, owner);
        } catch {
          // The layer is gone.
        }
      }
    },
    [controller, owner],
  );

  const activeCount = Object.keys(applied).length;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {activeCount === 0
            ? t('noFiltersActive')
            : t('filtersActive', { count: activeCount, formatted: activeCount.toLocaleString(locale) })}
        </p>
        {config.allowReset && (
          <Button variant="ghost" size="sm" disabled={activeCount === 0} onClick={() => setApplied({})}>
            <FunnelXIcon /> {t('resetAll')}
          </Button>
        )}
      </div>
      <ul className="space-y-2">
        {config.filters.map((definition) => (
          <FilterCard
            key={definition.id}
            definition={definition}
            layer={layers.find((layer) => layer.id === definition.layerId)}
            inputs={inputs[definition.id] ?? {}}
            applied={applied[definition.id]}
            problems={build.problems[definition.id] ?? []}
            onInputsChange={(next) => setInputs((current) => ({ ...current, [definition.id]: next }))}
            onApply={(values) => apply(definition, values)}
            onRemove={() => setApplied(({ [definition.id]: _removed, ...rest }) => rest)}
          />
        ))}
      </ul>
    </div>
  );
}

interface FilterCardProps {
  definition: FilterDefinition;
  layer: Layer | undefined;
  inputs: ParameterInputs;
  applied: ParameterInputs | undefined;
  problems: readonly string[];
  onInputsChange: (inputs: ParameterInputs) => void;
  onApply: (inputs: ParameterInputs) => void;
  onRemove: () => void;
}

function FilterCard({
  definition,
  layer,
  inputs,
  applied,
  problems,
  onInputsChange,
  onApply,
  onRemove,
}: FilterCardProps) {
  const id = useId();
  const { t } = useWidgetTranslation();
  const [invalid, setInvalid] = useState<string[]>([]);
  const active = applied !== undefined;
  const dirty = active && applied !== inputs;
  const loadOptions = useMemo(
    () =>
      layer
        ? createListOptionsLoader({
            layer,
            ...(definition.sublayer !== undefined ? { sublayer: definition.sublayer } : {}),
          })
        : null,
    [layer, definition.sublayer],
  );

  const apply = (): void => {
    const rendered = renderWhereTemplate(definition.where, definition.parameters, inputs);
    if (!rendered.ok) {
      setInvalid([...rendered.missing, ...rendered.invalid]);
      return;
    }
    setInvalid([]);
    onApply(inputs);
  };

  return (
    <li
      className={cn(
        'rounded-xl border p-3 transition-colors',
        active ? 'border-primary/50 bg-primary/5' : 'bg-card',
        !layer && 'opacity-60',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <label htmlFor={id} className="block text-sm font-medium">
            {definition.title}
          </label>
          <p className="truncate text-xs text-muted-foreground">
            {definition.description ?? layer?.title ?? definition.layerId}
          </p>
        </div>
        {active && (
          <Badge variant="secondary" className="mt-0.5">
            {t('card.on')}
          </Badge>
        )}
        <Switch
          id={id}
          checked={active}
          disabled={!layer}
          onCheckedChange={(checked) => (checked ? apply() : onRemove())}
          aria-describedby={!layer ? `${id}-missing` : undefined}
        />
      </div>

      {!layer && (
        <p id={`${id}-missing`} className="mt-2 flex items-center gap-1.5 text-xs text-destructive">
          <TriangleAlertIcon className="size-3.5" aria-hidden="true" />{' '}
          {t('card.layerMissing', { layerId: definition.layerId })}
        </p>
      )}

      {layer && loadOptions && definition.parameters.length > 0 && (
        <div className="mt-3 space-y-2 border-t pt-3">
          <WhereParameterFields
            parameters={definition.parameters}
            inputs={inputs}
            onChange={(name, input) => onInputsChange({ ...inputs, [name]: input })}
            loadOptions={loadOptions}
            invalid={[...invalid, ...problems]}
          />
          {(dirty || !active) && (
            <Button size="sm" variant={active ? 'default' : 'outline'} className="w-full" onClick={apply}>
              <CheckIcon /> {active ? t('card.update') : t('card.apply')}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
