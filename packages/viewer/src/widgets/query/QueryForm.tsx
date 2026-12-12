import type { Layer, QueryDefinition, QuerySpatialFilter } from '@ignaciofagian/gisbuilder-config';
import {
  EraserIcon,
  LassoIcon,
  LoaderCircleIcon,
  PentagonIcon,
  PlayIcon,
  SquareDashedIcon,
  type LucideIcon,
} from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { WhereParameterFields } from '@/components/where-parameter-fields';
import { useWidgetTranslation } from '@/core/i18n';
import { createListOptionsLoader } from '@/lib/layer-features';
import type { ParameterInput, ParameterInputs } from '@/lib/where-template';
import type { AreaSketch, AreaTool } from './use-area-sketch';

export type SpatialChoice = 'anywhere' | QuerySpatialFilter;

/** Translation keys of the spatial filter choices. */
const SPATIAL_LABEL_KEYS: Record<SpatialChoice, string> = {
  anywhere: 'form.spatial.anywhere',
  extent: 'form.spatial.extent',
  shape: 'form.spatial.shape',
};

/** `labelKey`/`drawKey`: translation keys of the tool name and of its "draw a ..." label. */
const AREA_TOOLS: { tool: AreaTool; labelKey: string; drawKey: string; icon: LucideIcon }[] = [
  {
    tool: 'rectangle',
    labelKey: 'form.tools.rectangle',
    drawKey: 'form.tools.drawRectangle',
    icon: SquareDashedIcon,
  },
  { tool: 'polygon', labelKey: 'form.tools.polygon', drawKey: 'form.tools.drawPolygon', icon: PentagonIcon },
  { tool: 'freehand', labelKey: 'form.tools.freehand', drawKey: 'form.tools.drawFreehand', icon: LassoIcon },
];

export interface QueryFormProps {
  query: QueryDefinition;
  layer: Layer;
  inputs: ParameterInputs;
  onInputChange: (name: string, input: ParameterInput) => void;
  spatial: SpatialChoice;
  onSpatialChange: (choice: SpatialChoice) => void;
  sketch: AreaSketch;
  running: boolean;
  invalid: readonly string[];
  error: string | null;
  onRun: () => void;
}

export function QueryForm({
  query,
  layer,
  inputs,
  onInputChange,
  spatial,
  onSpatialChange,
  sketch,
  running,
  invalid,
  error,
  onRun,
}: QueryFormProps) {
  const { t } = useWidgetTranslation();
  const spatialId = useId();
  const [submitted, setSubmitted] = useState(false);
  const loadOptions = useMemo(
    () =>
      createListOptionsLoader({
        layer,
        ...(query.sublayer !== undefined ? { sublayer: query.sublayer } : {}),
      }),
    [layer, query.sublayer],
  );
  const choices: SpatialChoice[] = ['anywhere', ...query.spatialFilters];
  const needsArea = spatial === 'shape' && !sketch.area;

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);
        if (!needsArea) onRun();
      }}
    >
      {query.description && <p className="text-sm text-muted-foreground">{query.description}</p>}

      {query.parameters.length > 0 && (
        <WhereParameterFields
          parameters={query.parameters}
          inputs={inputs}
          onChange={onInputChange}
          loadOptions={loadOptions}
          invalid={submitted ? invalid : []}
          disabled={running}
        />
      )}

      {choices.length > 1 && (
        <fieldset className="space-y-2">
          <legend className="text-xs font-medium">{t('form.spatial.label')}</legend>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            className="w-full"
            value={spatial}
            aria-label={t('form.spatial.label')}
            onValueChange={(value) => value && onSpatialChange(value as SpatialChoice)}
          >
            {choices.map((choice) => (
              <ToggleGroupItem key={choice} value={choice} className="flex-1 text-xs">
                {t(SPATIAL_LABEL_KEYS[choice])}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>

          {spatial === 'shape' && (
            <div className="space-y-2 rounded-lg border border-dashed p-2.5">
              <div className="flex items-center gap-1" role="group" aria-labelledby={spatialId}>
                <Label id={spatialId} className="mr-auto text-xs font-normal text-muted-foreground">
                  {sketch.activeTool
                    ? t('form.area.drawing')
                    : sketch.area
                      ? t('form.area.ready')
                      : t('form.area.draw')}
                </Label>
                {AREA_TOOLS.map(({ tool, labelKey, drawKey, icon: Icon }) => (
                  <Button
                    key={tool}
                    type="button"
                    size="icon-sm"
                    variant={sketch.activeTool === tool ? 'default' : 'ghost'}
                    aria-pressed={sketch.activeTool === tool}
                    aria-label={t(drawKey)}
                    title={t(labelKey)}
                    onClick={() => (sketch.activeTool === tool ? sketch.stop() : sketch.start(tool))}
                  >
                    <Icon />
                  </Button>
                ))}
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={t('form.area.clear')}
                  title={t('form.area.clearShort')}
                  disabled={!sketch.area}
                  onClick={sketch.clear}
                >
                  <EraserIcon />
                </Button>
              </div>
              {submitted && needsArea && (
                <p role="alert" className="text-xs text-destructive">
                  {t('form.area.required')}
                </p>
              )}
            </div>
          )}
        </fieldset>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 p-2 text-xs text-destructive"
        >
          {error}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={running}>
        {running ? (
          <LoaderCircleIcon className="animate-spin" aria-hidden="true" />
        ) : (
          <PlayIcon aria-hidden="true" />
        )}
        {running ? t('form.running') : t('form.run')}
      </Button>
    </form>
  );
}
