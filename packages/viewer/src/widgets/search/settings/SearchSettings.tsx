import {
  ARCGIS_WORLD_GEOCODER_URL,
  type SearchSourceInput,
  type SearchWidgetConfigInput,
} from '@ignaciofagian/gisbuilder-config';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  CircleAlertIcon,
  GlobeIcon,
  LayersIcon,
  LoaderCircleIcon,
  MapPinnedIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { SettingsContext, SettingsIssue, WidgetSettingsProps } from '@/core/widgets/settings';
import { getFeatureLayerInfo, type FieldInfo } from '@/lib/arcgis-rest';
import { cn } from '@/lib/utils';

type Source = SearchSourceInput;
type LayerSource = Extract<Source, { type: 'layer' }>;

/** The value of the layer picker that means "a layer given by its URL". */
const BY_URL = '__url__';

const TEXT_TYPES = new Set(['esriFieldTypeString', 'esriFieldTypeGUID', 'esriFieldTypeGlobalID']);
const SEARCHABLE_TYPES = new Set([
  ...TEXT_TYPES,
  'esriFieldTypeOID',
  'esriFieldTypeInteger',
  'esriFieldTypeSmallInteger',
  'esriFieldTypeBigInteger',
  'esriFieldTypeDouble',
  'esriFieldTypeSingle',
]);

function Row({
  label,
  hint,
  inline,
  children,
}: {
  label: string;
  hint?: string;
  inline?: boolean;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <div className={cn(inline ? 'flex min-h-8 items-center justify-between gap-3' : 'space-y-1.5')}>
        <Label htmlFor={id} className="text-xs font-medium">
          {label}
        </Label>
        {children(id)}
      </div>
      {hint && <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Issues({ issues }: { issues: readonly SettingsIssue[] }) {
  return issues.map((issue) => (
    <p
      key={`${issue.path.join('.')}:${issue.message}`}
      role="alert"
      className="flex items-start gap-1.5 text-xs text-destructive"
    >
      <CircleAlertIcon className="mt-px size-3.5 shrink-0" />
      {issue.message}
    </p>
  ));
}

function NumberInput({
  id,
  value,
  placeholder,
  min,
  max,
  onChange,
}: {
  id: string;
  value: number | undefined;
  placeholder?: string;
  min?: number;
  max?: number;
  onChange: (value: number | undefined) => void;
}) {
  return (
    <Input
      id={id}
      type="number"
      className="h-8 w-20 text-right"
      min={min}
      max={max}
      value={value ?? ''}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value === '' ? undefined : Number(event.target.value))}
    />
  );
}

/** URL of the ArcGIS layer a layer source searches: one of the app's layers, or its own URL. */
function layerUrl(source: LayerSource, context: SettingsContext): string | undefined {
  if (source.layerId) {
    const layer = context.layers.find((candidate) => candidate.id === source.layerId);
    return layer?.source.type === 'arcgis-feature' ? layer.source.url : undefined;
  }
  return source.url;
}

interface FieldsState {
  url?: string;
  fields?: FieldInfo[];
  error?: string;
}

/** A layer endpoint of an ArcGIS service, such as `.../FeatureServer/0` or `.../MapServer/2`. */
const LAYER_URL = /^https?:\/\/.+\/(FeatureServer|MapServer)\/\d+\/?$/i;

/** Pause after the last keystroke in the URL field before reading the layer. */
const READ_DELAY_MS = 500;

/**
 * The fields of an ArcGIS layer, read from its service, for the field
 * pickers. The layer is read once the URL looks complete and the user has
 * stopped typing, not on every keystroke.
 */
function useLayerFields(url: string | undefined): { fields?: FieldInfo[]; error?: string; loading: boolean } {
  const [state, setState] = useState<FieldsState>({});
  const readable = url !== undefined && LAYER_URL.test(url);
  useEffect(() => {
    if (!url || !readable) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      getFeatureLayerInfo(url, controller.signal).then(
        (info) => setState({ url, fields: info.fields ?? [] }),
        (error: unknown) => {
          if (!controller.signal.aborted)
            setState({ url, error: error instanceof Error ? error.message : String(error) });
        },
      );
    }, READ_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, readable]);
  if (!url || !readable) return { loading: false };
  if (state.url !== url) return { loading: true };
  return { fields: state.fields, error: state.error, loading: false };
}

/** Geometry bookkeeping fields (`Shape_Length`, `SHAPE.AREA`...) that nobody searches by. */
function isGeometryField(name: string): boolean {
  return /^shape([._]|$)/i.test(name) || /\.(shape|st_area|st_length)/i.test(name);
}

function LayerSourceFields({
  source,
  onChange,
  context,
}: {
  source: LayerSource;
  onChange: (next: LayerSource) => void;
  context: SettingsContext;
}) {
  const appLayers = context.layers.filter((layer) => layer.source.type === 'arcgis-feature');
  const url = layerUrl(source, context);
  const { fields, error, loading } = useLayerFields(url);
  const searchable =
    fields?.filter((field) => SEARCHABLE_TYPES.has(field.type) && !isGeometryField(field.name)) ?? [];
  const selected = new Set(source.searchFields);
  const label = (field: FieldInfo): string =>
    field.alias && field.alias !== field.name ? `${field.alias} (${field.name})` : field.name;

  const toggleField = (name: string, checked: boolean): void => {
    const searchFields = checked
      ? [...source.searchFields, name]
      : source.searchFields.filter((field) => field !== name);
    const displayField =
      source.displayField && searchFields.includes(source.displayField) ? source.displayField : undefined;
    onChange({ ...source, searchFields, displayField });
  };

  return (
    <>
      <Row label="Layer">
        {(id) => (
          <Select
            value={source.layerId ?? BY_URL}
            onValueChange={(value) => {
              const picked = appLayers.find((layer) => layer.id === value);
              onChange(
                value === BY_URL
                  ? {
                      ...source,
                      layerId: undefined,
                      url: source.url ?? url,
                      searchFields: [],
                      displayField: undefined,
                    }
                  : {
                      ...source,
                      layerId: value,
                      url: undefined,
                      title: source.title || picked?.title || 'Layer',
                      searchFields: [],
                      displayField: undefined,
                    },
              );
            }}
          >
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {appLayers.map((layer) => (
                <SelectItem key={layer.id} value={layer.id}>
                  {layer.title}
                </SelectItem>
              ))}
              <SelectItem value={BY_URL}>Another layer, by its URL</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Row>
      {!source.layerId && (
        <Row
          label="Layer URL"
          hint="A feature layer or map service layer, such as .../FeatureServer/0 or .../MapServer/2."
        >
          {(id) => (
            <Input
              id={id}
              value={source.url ?? ''}
              placeholder="https://.../FeatureServer/0"
              onChange={(event) => onChange({ ...source, url: event.target.value || undefined })}
            />
          )}
        </Row>
      )}

      <div className="space-y-1.5">
        <p className="text-xs font-medium">Search in these fields</p>
        {loading && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <LoaderCircleIcon className="size-3.5 animate-spin" /> Reading the layer's fields…
          </p>
        )}
        {error && <p className="text-xs text-destructive">Could not read the layer's fields: {error}</p>}
        {!loading && !fields && !error && (
          <p className="text-xs text-muted-foreground">
            {url ? 'Enter the full URL of a layer, ending in its number.' : 'Choose a layer first.'}
          </p>
        )}
        {searchable.length > 0 && (
          <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border p-2">
            {searchable.map((field) => (
              <label key={field.name} className="flex cursor-pointer items-center gap-2 text-xs">
                <Checkbox
                  checked={selected.has(field.name)}
                  onCheckedChange={(checked) => toggleField(field.name, checked === true)}
                />
                <span className="truncate">{label(field)}</span>
              </label>
            ))}
          </div>
        )}
        {/* Fields kept from the config that the service does not list (or could not be read). */}
        {source.searchFields
          .filter((name) => !searchable.some((field) => field.name === name))
          .map((name) => (
            <label key={name} className="flex items-center gap-2 text-xs text-muted-foreground">
              <Checkbox checked onCheckedChange={() => toggleField(name, false)} />
              {name}
            </label>
          ))}
      </div>

      {source.searchFields.length > 1 && (
        <Row label="Show in the results">
          {(id) => (
            <Select
              value={source.displayField ?? source.searchFields[0]}
              onValueChange={(displayField) => onChange({ ...source, displayField })}
            >
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {source.searchFields.map((name) => {
                  const field = fields?.find((candidate) => candidate.name === name);
                  return (
                    <SelectItem key={name} value={name}>
                      {field ? label(field) : name}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          )}
        </Row>
      )}
      <Row label="Whole value only" hint="Off: finds the text anywhere in the field, ignoring case." inline>
        {(id) => (
          <Switch
            id={id}
            checked={source.exactMatch ?? false}
            onCheckedChange={(exactMatch) => onChange({ ...source, exactMatch })}
          />
        )}
      </Row>
    </>
  );
}

const SOURCE_KINDS = {
  'arcgis-geocoder': { icon: MapPinnedIcon, label: 'ArcGIS geocoder' },
  nominatim: { icon: GlobeIcon, label: 'OpenStreetMap places' },
  layer: { icon: LayersIcon, label: 'Layer' },
} as const;

function defaultTitle(source: Source): string {
  if (source.title) return source.title;
  return source.type === 'arcgis-geocoder' ? 'Address' : source.type === 'nominatim' ? 'Places' : 'Layer';
}

function SourceCard({
  source,
  index,
  count,
  open,
  issues,
  context,
  onToggle,
  onChange,
  onMove,
  onRemove,
}: {
  source: Source;
  index: number;
  count: number;
  open: boolean;
  issues: readonly SettingsIssue[];
  context: SettingsContext;
  onToggle: () => void;
  onChange: (next: Source) => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
}) {
  const kind = SOURCE_KINDS[source.type];
  const Icon = kind.icon;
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
            <span className="block truncate text-[13px]">{defaultTitle(source)}</span>
            <span className="block truncate text-[11px] text-muted-foreground">{kind.label}</span>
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
          aria-label={`Remove ${defaultTitle(source)}`}
          onClick={onRemove}
        >
          <Trash2Icon />
        </Button>
      </div>
      {open && (
        <div className="space-y-3 border-t p-3">
          <Row label="Name" hint="Shown above its results and in the source menu.">
            {(id) => (
              <Input
                id={id}
                value={source.title ?? ''}
                placeholder={defaultTitle(source)}
                onChange={(event) => onChange({ ...source, title: event.target.value } as Source)}
              />
            )}
          </Row>
          {source.type === 'arcgis-geocoder' && (
            <>
              <Row
                label="Geocoding service"
                hint="Leave empty for Esri's World Geocoder, or use your organization's locator."
              >
                {(id) => (
                  <Input
                    id={id}
                    value={source.url === ARCGIS_WORLD_GEOCODER_URL ? '' : (source.url ?? '')}
                    placeholder="Esri World Geocoder"
                    onChange={(event) => onChange({ ...source, url: event.target.value || undefined })}
                  />
                )}
              </Row>
              <Row
                label="Countries"
                hint="Country codes, comma separated, such as UY or UY,AR. Empty: the whole world."
              >
                {(id) => (
                  <Input
                    id={id}
                    value={source.countryCode ?? ''}
                    placeholder="All"
                    onChange={(event) =>
                      onChange({ ...source, countryCode: event.target.value || undefined })
                    }
                  />
                )}
              </Row>
            </>
          )}
          {source.type === 'nominatim' && (
            <Row
              label="Countries"
              hint="Country codes, comma separated, such as uy or uy,ar. Empty: the whole world."
            >
              {(id) => (
                <Input
                  id={id}
                  value={source.countryCodes ?? ''}
                  placeholder="All"
                  onChange={(event) => onChange({ ...source, countryCodes: event.target.value || undefined })}
                />
              )}
            </Row>
          )}
          {source.type === 'layer' && (
            <LayerSourceFields source={source} onChange={onChange} context={context} />
          )}

          <Row label="Only in the visible map" hint="Look only inside the part of the map on screen." inline>
            {(id) => (
              <Switch
                id={id}
                checked={source.searchInMapExtent ?? false}
                onCheckedChange={(searchInMapExtent) => onChange({ ...source, searchInMapExtent })}
              />
            )}
          </Row>
          <Row label="Results" inline>
            {(id) => (
              <NumberInput
                id={id}
                value={source.maxResults}
                placeholder="6"
                min={1}
                max={50}
                onChange={(maxResults) => onChange({ ...source, maxResults })}
              />
            )}
          </Row>
          <Row label="Zoom to a result" hint="Empty: the zoom set for the whole search." inline>
            {(id) => (
              <NumberInput
                id={id}
                value={source.zoom}
                placeholder="Default"
                min={0}
                max={24}
                onChange={(zoom) => onChange({ ...source, zoom })}
              />
            )}
          </Row>
          <Row label="Box hint" hint="Text in the search box when this source is picked alone.">
            {(id) => (
              <Input
                id={id}
                value={source.placeholder ?? ''}
                placeholder={`Search ${defaultTitle(source)}`}
                onChange={(event) => onChange({ ...source, placeholder: event.target.value || undefined })}
              />
            )}
          </Row>
          <Issues issues={issues} />
        </div>
      )}
    </div>
  );
}

/**
 * Settings page of the Search widget, as WAB's Search setting: the search
 * box, then the list of sources, each with its own options. A layer source
 * reads the layer's fields from its service so they can be ticked.
 */
export default function SearchSettings({
  value,
  onChange,
  issues,
  context,
}: WidgetSettingsProps<SearchWidgetConfigInput>) {
  const sources: Source[] = value.sources ?? [{ type: 'nominatim', title: 'Places' }];
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const firstLayer = context.layers.find((layer) => layer.source.type === 'arcgis-feature');

  const setSources = (next: Source[]): void => onChange({ ...value, sources: next });
  const add = (source: Source): void => {
    setSources([...sources, source]);
    setOpenIndex(sources.length);
  };
  const move = (index: number, offset: -1 | 1): void => {
    const next = [...sources];
    const [moved] = next.splice(index, 1);
    next.splice(index + offset, 0, moved!);
    setSources(next);
    if (openIndex === index) setOpenIndex(index + offset);
  };
  const remove = (index: number): void => {
    setSources(sources.filter((_, position) => position !== index));
    setOpenIndex(null);
  };
  const sourceIssues = (index: number): SettingsIssue[] =>
    issues.filter((issue) => issue.path[0] === 'sources' && issue.path[1] === index);
  const otherIssues = issues.filter(
    (issue) => issue.path[0] !== 'sources' || typeof issue.path[1] !== 'number',
  );

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <Row label="Search box hint" hint="Text shown in the empty search box.">
          {(id) => (
            <Input
              id={id}
              value={value.placeholder ?? ''}
              placeholder="Search..."
              onChange={(event) => onChange({ ...value, placeholder: event.target.value || undefined })}
            />
          )}
        </Row>
        <Row label="Start after typing" hint="Characters typed before results appear." inline>
          {(id) => (
            <NumberInput
              id={id}
              value={value.minChars}
              placeholder="3"
              min={1}
              max={10}
              onChange={(minChars) => onChange({ ...value, minChars })}
            />
          )}
        </Row>
        <Row
          label="Zoom to a result"
          hint="For results that are a point. Areas are fitted to the screen."
          inline
        >
          {(id) => (
            <NumberInput
              id={id}
              value={value.resultZoom}
              placeholder="16"
              min={0}
              max={24}
              onChange={(resultZoom) => onChange({ ...value, resultZoom })}
            />
          )}
        </Row>
        <Row label="Show the popup of features found" inline>
          {(id) => (
            <Switch
              id={id}
              checked={value.showPopup ?? true}
              onCheckedChange={(showPopup) => onChange({ ...value, showPopup })}
            />
          )}
        </Row>
        {sources.length > 1 && (
          <Row
            label="Let users pick one source"
            hint="A menu in the search box to search one source only."
            inline
          >
            {(id) => (
              <Switch
                id={id}
                checked={value.sourcePicker ?? true}
                onCheckedChange={(sourcePicker) => onChange({ ...value, sourcePicker })}
              />
            )}
          </Row>
        )}
        <Issues issues={otherIssues} />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium">Search in</p>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-7 gap-1 text-xs">
                <PlusIcon />
                Add
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => add({ type: 'arcgis-geocoder', title: 'Address' })}>
                <MapPinnedIcon />
                Addresses (Esri World Geocoder)
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => add({ type: 'nominatim', title: 'Places' })}>
                <GlobeIcon />
                Places (OpenStreetMap)
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  add(
                    firstLayer
                      ? { type: 'layer', title: firstLayer.title, layerId: firstLayer.id, searchFields: [] }
                      : { type: 'layer', title: 'Layer', url: undefined, searchFields: [] },
                  )
                }
              >
                <LayersIcon />
                Features of a layer
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        {sources.length === 0 && (
          <p className="rounded-lg border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
            Add where to search: addresses, places or the features of a layer.
          </p>
        )}
        {sources.map((source, index) => (
          <SourceCard
            key={index}
            source={source}
            index={index}
            count={sources.length}
            open={openIndex === index}
            issues={sourceIssues(index)}
            context={context}
            onToggle={() => setOpenIndex(openIndex === index ? null : index)}
            onChange={(next) =>
              setSources(sources.map((current, position) => (position === index ? next : current)))
            }
            onMove={(offset) => move(index, offset)}
            onRemove={() => remove(index)}
          />
        ))}
      </div>
    </div>
  );
}
