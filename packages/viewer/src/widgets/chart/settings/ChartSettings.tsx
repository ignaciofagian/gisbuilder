import type {
  ChartInput,
  ChartMode,
  ChartStatistic,
  ChartType,
  ChartWidgetConfigInput,
  LayerInput,
} from '@ignaciofagian/gisbuilder-config';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChartBarBigIcon,
  ChartColumnIcon,
  ChartLineIcon,
  ChartPieIcon,
  ChevronDownIcon,
  LoaderCircleIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { useState } from 'react';
import {
  fieldLabel,
  isGeometryField,
  Issues,
  NumberInput,
  Row,
  useLayerFields,
} from '@/components/settings-form';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { SettingsIssue, WidgetSettingsProps } from '@/core/widgets/settings';
import type { FieldInfo } from '@/lib/arcgis-rest';
import { trimTrailingSlash } from '@/lib/url';
import { cn } from '@/lib/utils';

const CHART_TYPES: Record<ChartType, { label: string; icon: typeof ChartColumnIcon }> = {
  column: { label: 'Columns', icon: ChartColumnIcon },
  bar: { label: 'Bars', icon: ChartBarBigIcon },
  line: { label: 'Line', icon: ChartLineIcon },
  pie: { label: 'Pie', icon: ChartPieIcon },
};

const MODES: Record<ChartMode, { label: string; hint: string }> = {
  category: {
    label: 'By category',
    hint: 'Groups the features by a field and charts the count, or a statistic of other fields, per group.',
  },
  feature: {
    label: 'Each feature',
    hint: 'One entry per feature, labelled by a field, with the values of other fields.',
  },
  field: {
    label: 'Each field',
    hint: 'One entry per field, with a statistic of its values over every feature.',
  },
};

const STATISTICS: Record<ChartStatistic, string> = {
  count: 'Count of features',
  sum: 'Sum',
  avg: 'Average',
  min: 'Minimum',
  max: 'Maximum',
};

const NUMBER_TYPES = new Set([
  'esriFieldTypeSmallInteger',
  'esriFieldTypeInteger',
  'esriFieldTypeBigInteger',
  'esriFieldTypeSingle',
  'esriFieldTypeDouble',
]);

/** Layers a chart can read: ArcGIS feature and map image layers, and GeoJSON. */
function chartableLayers(layers: readonly LayerInput[]): LayerInput[] {
  return layers.filter((layer) =>
    ['arcgis-feature', 'arcgis-map-image', 'geojson'].includes(layer.source.type),
  );
}

/** URL of the ArcGIS layer behind a chart, to read its fields. */
function chartLayerUrl(layer: LayerInput | undefined, sublayer: number | undefined): string | undefined {
  if (layer?.source.type === 'arcgis-feature') return layer.source.url;
  if (layer?.source.type === 'arcgis-map-image' && sublayer !== undefined)
    return `${trimTrailingSlash(layer.source.url)}/${sublayer}`;
  return undefined;
}

/** A field picker from the layer's fields, or a text box when they cannot be read (GeoJSON). */
function FieldSelect({
  id,
  value,
  fields,
  onChange,
}: {
  id: string;
  value: string | undefined;
  fields: readonly FieldInfo[] | undefined;
  onChange: (value: string | undefined) => void;
}) {
  if (!fields) {
    return (
      <Input
        id={id}
        value={value ?? ''}
        placeholder="Field name"
        onChange={(event) => onChange(event.target.value || undefined)}
      />
    );
  }
  const known = fields.some((field) => field.name === value);
  return (
    <Select value={value ?? ''} onValueChange={(next) => onChange(next || undefined)}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue placeholder="Choose a field" />
      </SelectTrigger>
      <SelectContent>
        {value && !known && <SelectItem value={value}>{value}</SelectItem>}
        {fields.map((field) => (
          <SelectItem key={field.name} value={field.name}>
            {fieldLabel(field)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Numeric fields to tick, or a comma separated list when the fields cannot be read. */
function ValueFields({
  value,
  fields,
  onChange,
}: {
  value: readonly string[];
  fields: readonly FieldInfo[] | undefined;
  onChange: (value: string[]) => void;
}) {
  if (!fields) {
    return (
      <Row label="Value fields" hint="Numeric fields, comma separated.">
        {(id) => (
          <Input
            id={id}
            value={value.join(', ')}
            placeholder="POPULATION, AREA"
            onChange={(event) =>
              onChange(
                event.target.value
                  .split(',')
                  .map((name) => name.trim())
                  .filter(Boolean),
              )
            }
          />
        )}
      </Row>
    );
  }
  const numeric = fields.filter((field) => NUMBER_TYPES.has(field.type) && !isGeometryField(field.name));
  const selected = new Set(value);
  const toggle = (name: string, checked: boolean): void =>
    onChange(checked ? [...value, name] : value.filter((field) => field !== name));
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium">Value fields</p>
      {numeric.length === 0 ? (
        <p className="text-xs text-muted-foreground">The layer has no numeric fields.</p>
      ) : (
        <div className="max-h-44 space-y-1 overflow-y-auto rounded-md border p-2">
          {numeric.map((field) => (
            <label key={field.name} className="flex cursor-pointer items-center gap-2 text-xs">
              <Checkbox
                checked={selected.has(field.name)}
                onCheckedChange={(checked) => toggle(field.name, checked === true)}
              />
              <span className="truncate">{fieldLabel(field)}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function ChartFields({
  chart,
  layers,
  onChange,
}: {
  chart: ChartInput;
  layers: readonly LayerInput[];
  onChange: (next: ChartInput) => void;
}) {
  const layer = layers.find((candidate) => candidate.id === chart.layerId);
  const mapImage = layer?.source.type === 'arcgis-map-image';
  const { fields: allFields, error, loading } = useLayerFields(chartLayerUrl(layer, chart.sublayer));
  const fields = allFields?.filter((field) => !isGeometryField(field.name));
  const mode = chart.mode ?? 'category';
  const statistic = chart.statistic ?? 'count';
  const valueFields = chart.valueFields ?? [];
  const needsValues = mode !== 'category' || statistic !== 'count';

  return (
    <>
      <Row label="Title">
        {(id) => (
          <Input
            id={id}
            value={chart.title}
            onChange={(event) => onChange({ ...chart, title: event.target.value })}
          />
        )}
      </Row>
      <Row label="Description" hint="Optional text shown above the chart.">
        {(id) => (
          <Input
            id={id}
            value={chart.description ?? ''}
            onChange={(event) => onChange({ ...chart, description: event.target.value || undefined })}
          />
        )}
      </Row>
      <Row label="Layer">
        {(id) => (
          <Select
            value={chart.layerId}
            onValueChange={(layerId) =>
              onChange({
                ...chart,
                layerId,
                sublayer: undefined,
                categoryField: undefined,
                labelField: undefined,
                valueFields: [],
              })
            }
          >
            <SelectTrigger id={id} className="w-full">
              <SelectValue placeholder="Choose a layer" />
            </SelectTrigger>
            <SelectContent>
              {layers.map((candidate) => (
                <SelectItem key={candidate.id} value={candidate.id}>
                  {candidate.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Row>
      {mapImage && (
        <Row
          label="Sub-layer"
          hint="Number of the layer inside the map service, as in .../MapServer/2."
          inline
        >
          {(id) => (
            <NumberInput
              id={id}
              value={chart.sublayer}
              min={0}
              onChange={(sublayer) =>
                onChange({
                  ...chart,
                  sublayer,
                  categoryField: undefined,
                  labelField: undefined,
                  valueFields: [],
                })
              }
            />
          )}
        </Row>
      )}
      {loading && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <LoaderCircleIcon className="size-3.5 animate-spin" /> Reading the layer's fields…
        </p>
      )}
      {error && <p className="text-xs text-destructive">Could not read the layer's fields: {error}</p>}

      <Row label="Chart" hint={MODES[mode].hint}>
        {(id) => (
          <Select value={mode} onValueChange={(next) => onChange({ ...chart, mode: next as ChartMode })}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(MODES).map(([key, entry]) => (
                <SelectItem key={key} value={key}>
                  {entry.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Row>
      {mode === 'category' && (
        <Row label="Group by">
          {(id) => (
            <FieldSelect
              id={id}
              value={chart.categoryField}
              fields={fields}
              onChange={(categoryField) => onChange({ ...chart, categoryField })}
            />
          )}
        </Row>
      )}
      {mode === 'feature' && (
        <Row label="Label each feature with">
          {(id) => (
            <FieldSelect
              id={id}
              value={chart.labelField}
              fields={fields}
              onChange={(labelField) => onChange({ ...chart, labelField })}
            />
          )}
        </Row>
      )}
      {mode !== 'feature' && (
        <Row label="Statistic">
          {(id) => (
            <Select
              value={statistic}
              onValueChange={(next) => onChange({ ...chart, statistic: next as ChartStatistic })}
            >
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(STATISTICS)
                  .filter(([key]) => mode === 'category' || key !== 'count')
                  .map(([key, label]) => (
                    <SelectItem key={key} value={key}>
                      {label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          )}
        </Row>
      )}
      {needsValues && (
        <ValueFields
          value={valueFields}
          fields={fields}
          onChange={(next) => onChange({ ...chart, valueFields: next })}
        />
      )}

      <div className="space-y-1.5">
        <p className="text-xs font-medium">Type</p>
        <div className="grid grid-cols-4 gap-1.5">
          {Object.entries(CHART_TYPES).map(([key, entry]) => {
            const Icon = entry.icon;
            const active = (chart.type ?? 'column') === key;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...chart, type: key as ChartType })}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-md border py-2 text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  active
                    ? 'border-primary bg-primary/5 text-foreground'
                    : 'text-muted-foreground hover:bg-muted',
                )}
              >
                <Icon className="size-4" />
                {entry.label}
              </button>
            );
          })}
        </div>
      </div>

      {mode !== 'field' && (
        <Row label="Order">
          {(id) => (
            <Select
              value={`${chart.sortBy ?? 'value'}:${chart.sortOrder ?? 'desc'}`}
              onValueChange={(next) => {
                const [sortBy, sortOrder] = next.split(':') as ['value' | 'label' | 'none', 'asc' | 'desc'];
                onChange({ ...chart, sortBy, sortOrder });
              }}
            >
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="value:desc">Largest value first</SelectItem>
                <SelectItem value="value:asc">Smallest value first</SelectItem>
                <SelectItem value="label:asc">By label, A to Z</SelectItem>
                <SelectItem value="label:desc">By label, Z to A</SelectItem>
                <SelectItem value="none:desc">As in the data</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Row>
      )}
      {mode !== 'field' && (
        <Row label="Entries shown" hint="The rest are left out, with a note." inline>
          {(id) => (
            <NumberInput
              id={id}
              value={chart.maxEntries}
              placeholder="25"
              min={1}
              max={2000}
              onChange={(maxEntries) => onChange({ ...chart, maxEntries })}
            />
          )}
        </Row>
      )}
      <Row label="Show the values" inline>
        {(id) => (
          <Switch
            id={id}
            checked={chart.showValues ?? false}
            onCheckedChange={(showValues) => onChange({ ...chart, showValues })}
          />
        )}
      </Row>
      <Row label="Only features where" hint="Optional SQL, such as STATUS = 'Open'.">
        {(id) => (
          <Input
            id={id}
            className="font-mono text-xs"
            value={chart.where ?? ''}
            placeholder="All features"
            onChange={(event) => onChange({ ...chart, where: event.target.value || undefined })}
          />
        )}
      </Row>
    </>
  );
}

function ChartCard({
  chart,
  index,
  count,
  open,
  issues,
  layers,
  onToggle,
  onChange,
  onMove,
  onRemove,
}: {
  chart: ChartInput;
  index: number;
  count: number;
  open: boolean;
  issues: readonly SettingsIssue[];
  layers: readonly LayerInput[];
  onToggle: () => void;
  onChange: (next: ChartInput) => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
}) {
  const Icon = CHART_TYPES[chart.type ?? 'column'].icon;
  const layer = layers.find((candidate) => candidate.id === chart.layerId);
  return (
    <div className={cn('rounded-lg border', issues.length > 0 && 'border-destructive/60')}>
      <div className="flex items-center gap-1 py-1 pr-1 pl-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-2 rounded-sm py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground [&_svg]:size-3.5">
            <Icon />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px]">{chart.title || 'Untitled chart'}</span>
            <span className="block truncate text-[11px] text-muted-foreground">
              {layer?.title ?? 'No layer'}
            </span>
          </span>
          {issues.length > 0 && (
            <span
              aria-label={`${issues.length} to fix`}
              className="size-1.5 shrink-0 rounded-full bg-destructive"
            />
          )}
          <ChevronDownIcon
            className={cn('size-4 shrink-0 text-muted-foreground transition-transform', open && 'rotate-180')}
          />
        </button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="Move up"
          disabled={index === 0}
          onClick={() => onMove(-1)}
        >
          <ArrowUpIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label="Move down"
          disabled={index === count - 1}
          onClick={() => onMove(1)}
        >
          <ArrowDownIcon />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7 text-destructive hover:bg-destructive/10 hover:text-destructive"
          aria-label={`Remove ${chart.title || 'chart'}`}
          onClick={onRemove}
        >
          <Trash2Icon />
        </Button>
      </div>
      {open && (
        <div className="space-y-3 border-t p-3">
          <ChartFields chart={chart} layers={layers} onChange={onChange} />
          <Issues issues={issues} />
        </div>
      )}
    </div>
  );
}

/**
 * Settings page of the Chart widget, as WAB's Chart setting: which features
 * are charted, then the list of charts, each with its layer, fields and type.
 */
export default function ChartSettings({
  value,
  onChange,
  issues,
  context,
}: WidgetSettingsProps<ChartWidgetConfigInput>) {
  const charts = value.charts ?? [];
  const layers = chartableLayers(context.layers);
  const [openIndex, setOpenIndex] = useState<number | null>(charts.length === 1 ? 0 : null);

  const setCharts = (next: ChartInput[]): void => onChange({ ...value, charts: next });
  const add = (): void => {
    const layer = layers[0];
    setCharts([
      ...charts,
      { title: `Chart ${charts.length + 1}`, layerId: layer?.id ?? '', mode: 'category' },
    ]);
    setOpenIndex(charts.length);
  };
  const move = (index: number, offset: -1 | 1): void => {
    const next = [...charts];
    const [moved] = next.splice(index, 1);
    next.splice(index + offset, 0, moved!);
    setCharts(next);
    if (openIndex === index) setOpenIndex(index + offset);
  };
  const chartIssues = (index: number): SettingsIssue[] =>
    issues
      .filter((issue) => issue.path[0] === 'charts' && issue.path[1] === index)
      .map((issue) => ({ ...issue, path: issue.path.slice(2) }));
  const otherIssues = issues.filter(
    (issue) => issue.path[0] !== 'charts' || typeof issue.path[1] !== 'number',
  );

  return (
    <div className="space-y-4">
      <Row label="Chart the features" hint="In the visible map, the charts update as the map moves.">
        {(id) => (
          <Select
            value={value.scope ?? 'extent'}
            onValueChange={(scope) => onChange({ ...value, scope: scope as 'extent' | 'all' })}
          >
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="extent">In the visible map</SelectItem>
              <SelectItem value="all">All of them</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Row>
      <Issues issues={otherIssues} />

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium">Charts</p>
          <Button
            variant="outline"
            size="sm"
            className="h-7 gap-1 text-xs"
            onClick={add}
            disabled={layers.length === 0}
          >
            <PlusIcon />
            Add
          </Button>
        </div>
        {layers.length === 0 && (
          <p className="text-xs text-muted-foreground">
            Add an ArcGIS or GeoJSON layer to the map to chart its data.
          </p>
        )}
        {charts.length === 0 && layers.length > 0 && (
          <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
            Add a chart of one of the map's layers.
          </p>
        )}
        {charts.map((chart, index) => (
          <ChartCard
            key={index}
            chart={chart}
            index={index}
            count={charts.length}
            open={openIndex === index}
            issues={chartIssues(index)}
            layers={layers}
            onToggle={() => setOpenIndex(openIndex === index ? null : index)}
            onChange={(next) =>
              setCharts(charts.map((current, position) => (position === index ? next : current)))
            }
            onMove={(offset) => move(index, offset)}
            onRemove={() => {
              setCharts(charts.filter((_, position) => position !== index));
              setOpenIndex(null);
            }}
          />
        ))}
      </div>
    </div>
  );
}
