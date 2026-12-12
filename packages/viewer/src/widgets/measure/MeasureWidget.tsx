import type { MeasureTool, MeasureWidgetConfig, UnitSystem } from '@ignaciofagian/gisbuilder-config';
import { EraserIcon, MapPinIcon, PentagonIcon, RulerIcon, SquareIcon, type LucideIcon } from 'lucide-react';
import { MapControlButton, MapControlGroup } from '@/components/map-control';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { cn } from '@/lib/utils';
import { useMeasure, type MeasureState } from './use-measure';

/** Icon of each tool; its label (`tools.<tool>`) and hint (`hints.<tool>`) are translated. */
const TOOL_ICONS: Record<MeasureTool, LucideIcon> = {
  distance: RulerIcon,
  area: PentagonIcon,
  location: MapPinIcon,
};

const UNIT_SYSTEMS: readonly UnitSystem[] = ['metric', 'imperial'];

export default function MeasureWidget({ config, instance }: WidgetProps<MeasureWidgetConfig>) {
  const compact = instance.placement.type === 'map-control';
  const state = useMeasure(instance.id, config, instance.placement.type === 'panel');
  return compact ? (
    <CompactMeasure config={config} state={state} />
  ) : (
    <PanelMeasure config={config} state={state} />
  );
}

function PanelMeasure({ config, state }: { config: MeasureWidgetConfig; state: MeasureState }) {
  const { t } = useWidgetTranslation();
  const { activeTool, measurement, unitSystem, formatter } = state;
  const shownTool = activeTool ?? measurement?.tool ?? null;

  return (
    <div className="space-y-5">
      <ToggleGroup
        type="single"
        variant="outline"
        className="w-full"
        aria-label={t('tools.label')}
        value={activeTool ?? ''}
        onValueChange={(value) => (value ? state.toggleTool(value as MeasureTool) : state.stop())}
      >
        {config.tools.map((tool) => {
          const label = t(`tools.${tool}`);
          const Icon = TOOL_ICONS[tool];
          return (
            <ToggleGroupItem key={tool} value={tool} className="flex-1 gap-1.5" aria-label={label}>
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>

      <section
        aria-live="polite"
        className={cn(
          'relative overflow-hidden rounded-xl border p-4 transition-colors',
          activeTool ? 'border-primary/40 bg-primary/5' : 'bg-muted/40',
        )}
      >
        {measurement ? (
          <>
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {t(`tools.${measurement.tool}`)}
            </p>
            <p className="mt-1 text-2xl font-semibold break-words tabular-nums">
              {formatter.primary(measurement)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{formatter.secondary(measurement)}</p>
          </>
        ) : (
          <div className="flex items-start gap-3 text-sm text-muted-foreground">
            <SquareIcon className="mt-0.5 size-4 shrink-0 opacity-50" aria-hidden="true" />
            <p>{shownTool ? t(`hints.${shownTool}`) : t('hints.pickTool')}</p>
          </div>
        )}
      </section>

      {activeTool && measurement && (
        <p className="text-xs text-muted-foreground">{t(`hints.${activeTool}`)}</p>
      )}

      <div className="flex items-center justify-between gap-2">
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          aria-label={t('units.label')}
          value={unitSystem}
          onValueChange={(value) => value && state.setUnitSystem(value as UnitSystem)}
        >
          {UNIT_SYSTEMS.map((system) => (
            <ToggleGroupItem key={system} value={system} className="px-3">
              {t(`units.${system}`)}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button variant="ghost" size="sm" onClick={state.clear} disabled={!measurement}>
          <EraserIcon /> {t('clear')}
        </Button>
      </div>
    </div>
  );
}

/** Map-control mode: one button per tool, units switch and clear. Results show as a label on the map. */
function CompactMeasure({ config, state }: { config: MeasureWidgetConfig; state: MeasureState }) {
  const { t } = useWidgetTranslation();
  const { activeTool, measurement, unitSystem } = state;
  const nextSystem: UnitSystem = unitSystem === 'metric' ? 'imperial' : 'metric';
  return (
    <MapControlGroup>
      {config.tools.map((tool) => {
        const Icon = TOOL_ICONS[tool];
        const active = activeTool === tool;
        return (
          <MapControlButton
            key={tool}
            grouped
            label={active ? t(`compact.stop.${tool}`) : t(`compact.start.${tool}`)}
            aria-pressed={active}
            className={cn(
              active &&
                'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground',
            )}
            onClick={() => state.toggleTool(tool)}
          >
            <Icon />
          </MapControlButton>
        );
      })}
      <MapControlButton
        grouped
        label={t(`units.switchTo.${nextSystem}`)}
        className="text-[0.65rem] font-semibold"
        onClick={() => state.setUnitSystem(nextSystem)}
      >
        {unitSystem === 'metric' ? 'm' : 'ft'}
      </MapControlButton>
      {measurement && (
        <MapControlButton grouped label={t('clearMeasurement')} onClick={state.clear}>
          <EraserIcon />
        </MapControlButton>
      )}
    </MapControlGroup>
  );
}
