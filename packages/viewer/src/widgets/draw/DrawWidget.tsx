import type { DrawWidgetConfig, UnitSystem } from '@ignaciofagian/gisbuilder-config';
import {
  CircleIcon,
  DownloadIcon,
  EraserIcon,
  MapPinIcon,
  MousePointer2Icon,
  PenToolIcon,
  PentagonIcon,
  Redo2Icon,
  SignatureIcon,
  SplineIcon,
  SquareIcon,
  Trash2Icon,
  TypeIcon,
  Undo2Icon,
  UploadIcon,
  type LucideIcon,
} from 'lucide-react';
import { useId, useRef, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { errorMessage } from '@/lib/async';
import { downloadGeoJson } from '@/lib/download';
import { parseGeoJson } from '@/lib/geojson';
import { cn } from '@/lib/utils';
import { useDraw, type ActiveTool } from './use-draw';

/** Icon of each tool; its label and hint are the `tools.<tool>.label` / `tools.<tool>.hint` translations. */
const TOOL_ICONS: Record<ActiveTool, LucideIcon> = {
  select: MousePointer2Icon,
  point: MapPinIcon,
  line: SplineIcon,
  polygon: PentagonIcon,
  rectangle: SquareIcon,
  circle: CircleIcon,
  freehand: SignatureIcon,
  text: TypeIcon,
};

const UNIT_SYSTEMS: readonly UnitSystem[] = ['metric', 'imperial'];
const POLYGON_MODES = new Set(['polygon', 'rectangle', 'circle', 'freehand']);
const POLYGON_TOOLS = new Set<ActiveTool>(['polygon', 'rectangle', 'circle', 'freehand']);

export default function DrawWidget({ config, instance }: WidgetProps<DrawWidgetConfig>) {
  const state = useDraw(instance.id, config);
  const { t, locale } = useWidgetTranslation();
  const fileInput = useRef<HTMLInputElement>(null);
  const ids = { text: useId(), measurements: useId() };
  const tools: ActiveTool[] = ['select', ...config.tools];
  const hint = state.activeTool ? t(`tools.${state.activeTool}.hint`) : t('pickTool');

  // Which style controls apply: the selected shape's, or the active tool's.
  const kind = state.selectedMode ?? (state.activeTool === 'line' ? 'linestring' : state.activeTool);
  const showText = kind === 'text';
  const showFill = kind !== null && (POLYGON_MODES.has(kind) || POLYGON_TOOLS.has(kind as ActiveTool));
  const showMarker = kind === 'point';
  const showWidth = kind !== null && kind !== 'point' && kind !== 'text' && kind !== 'select';

  const importFile = async (file: File): Promise<void> => {
    try {
      const { added, rejected } = state.importGeoJson(parseGeoJson(await file.text()));
      toast.success(
        t('import.success', { count: added, formatted: added.toLocaleString(locale) }),
        rejected > 0
          ? {
              description: t('import.rejected', {
                count: rejected,
                formatted: rejected.toLocaleString(locale),
              }),
            }
          : undefined,
      );
    } catch (error) {
      toast.error(t('import.error', { name: file.name }), { description: errorMessage(error) });
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-1" role="toolbar" aria-label={t('toolbar')}>
        {tools.map((tool) => {
          const Icon = TOOL_ICONS[tool];
          const active = state.activeTool === tool;
          return (
            <Button
              key={tool}
              variant={active ? 'default' : 'outline'}
              aria-pressed={active}
              className={cn('h-auto flex-col gap-1 py-2 text-[0.7rem]', !active && 'bg-card')}
              onClick={() => state.toggleTool(tool)}
            >
              <Icon className="size-4" aria-hidden="true" />
              {t(`tools.${tool}.label`)}
            </Button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {hint}
      </p>

      {showText && (
        <div className="space-y-1.5">
          <Label htmlFor={ids.text} className="text-xs">
            {t('labelText')}
          </Label>
          <Input
            id={ids.text}
            value={state.text}
            onChange={(event) => state.setText(event.target.value)}
            className="h-8"
          />
        </div>
      )}

      <section aria-label={t('style.title')} className="space-y-3 rounded-xl border bg-muted/30 p-3">
        <ColorPicker
          palette={config.palette}
          value={state.style.color}
          onChange={(color) => state.setStyle({ color })}
        />
        {showWidth && (
          <StyleSlider
            label={t('style.lineWidth')}
            value={state.style.width}
            min={0.5}
            max={12}
            step={0.5}
            unit="px"
            onChange={(width) => state.setStyle({ width })}
          />
        )}
        {showFill && (
          <StyleSlider
            label={t('style.fillOpacity')}
            value={Math.round(state.style.fillOpacity * 100)}
            min={0}
            max={100}
            step={5}
            unit="%"
            onChange={(value) => state.setStyle({ fillOpacity: value / 100 })}
          />
        )}
        {showMarker && (
          <StyleSlider
            label={t('style.markerSize')}
            value={state.style.markerSize}
            min={4}
            max={30}
            step={1}
            unit="px"
            onChange={(markerSize) => state.setStyle({ markerSize })}
          />
        )}
        {showText && (
          <StyleSlider
            label={t('style.textSize')}
            value={state.style.textSize}
            min={8}
            max={36}
            step={1}
            unit="px"
            onChange={(textSize) => state.setStyle({ textSize })}
          />
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <Switch
          id={ids.measurements}
          size="sm"
          checked={state.showMeasurements}
          onCheckedChange={state.setShowMeasurements}
        />
        <Label htmlFor={ids.measurements} className="mr-auto text-xs font-normal">
          {t('showMeasurements')}
        </Label>
        {state.showMeasurements && (
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            aria-label={t('units.label')}
            value={state.unitSystem}
            onValueChange={(value) => value && state.setUnitSystem(value as UnitSystem)}
          >
            {UNIT_SYSTEMS.map((system) => (
              <ToggleGroupItem key={system} value={system} className="px-2.5 text-xs">
                {t(`units.${system}`)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1 border-t pt-3">
        <ActionButton label={t('actions.undo')} onClick={state.undo} disabled={!state.canUndo}>
          <Undo2Icon />
        </ActionButton>
        <ActionButton label={t('actions.redo')} onClick={state.redo} disabled={!state.canRedo}>
          <Redo2Icon />
        </ActionButton>
        <ActionButton
          label={t('actions.deleteSelected')}
          onClick={state.deleteSelected}
          disabled={state.selectedMode === null}
        >
          <Trash2Icon />
        </ActionButton>
        <ActionButton label={t('actions.clear')} onClick={state.clear} disabled={state.shapeCount === 0}>
          <EraserIcon />
        </ActionButton>
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
          <PenToolIcon className="mr-1 inline size-3.5 align-[-2px]" aria-hidden="true" />
          {t('shapeCount', { count: state.shapeCount, formatted: state.shapeCount.toLocaleString(locale) })}
        </span>
      </div>

      {(config.allowExport || config.allowImport) && (
        <div className="flex gap-2">
          {config.allowExport && (
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              disabled={state.shapeCount === 0}
              onClick={() => downloadGeoJson(state.exportGeoJson(), t('exportFileName'))}
            >
              <DownloadIcon /> {t('export')}
            </Button>
          )}
          {config.allowImport && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => fileInput.current?.click()}
              >
                <UploadIcon /> {t('import.button')}
              </Button>
              <input
                ref={fileInput}
                type="file"
                accept=".geojson,.json,application/geo+json,application/json"
                className="sr-only"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void importFile(file);
                }}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ColorPicker({
  palette,
  value,
  onChange,
}: {
  palette: readonly string[];
  value: string;
  onChange: (color: string) => void;
}) {
  const id = useId();
  const { t } = useWidgetTranslation();
  return (
    <div className="space-y-1.5">
      <p id={id} className="text-xs font-medium">
        {t('style.color')}
      </p>
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-labelledby={id}>
        {palette.map((color) => {
          const selected = color.toLowerCase() === value.toLowerCase();
          return (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={color}
              onClick={() => onChange(color)}
              // The swatch shows a configured map color, not a UI color.
              style={{ backgroundColor: color }}
              className={cn(
                'size-6 rounded-full border-2 border-background shadow-sm ring-offset-1 ring-offset-background transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                selected && 'ring-2 ring-foreground',
              )}
            />
          );
        })}
        <label className="relative ml-1 flex size-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-dashed text-[0.6rem] text-muted-foreground hover:border-foreground">
          <span aria-hidden="true">+</span>
          <input
            type="color"
            value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'}
            onChange={(event) => onChange(event.target.value)}
            aria-label={t('style.customColor')}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </label>
      </div>
    </div>
  );
}

function StyleSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span id={id} className="font-medium">
          {label}
        </span>
        <span className="text-muted-foreground tabular-nums">
          {value}
          {unit}
        </span>
      </div>
      <Slider
        aria-label={label}
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={([next]) => next !== undefined && onChange(next)}
      />
    </div>
  );
}

function ActionButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </Button>
  );
}
