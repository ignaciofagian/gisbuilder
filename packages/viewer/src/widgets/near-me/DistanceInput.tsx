import type { DistanceInput as DistanceInputKind, DistanceUnit } from '@ignaciofagian/gisbuilder-config';
import { useId, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { useWidgetTranslation } from '@/core/i18n';

/** Slider step giving about a hundred stops between 0 and `max`, rounded to 1, 2 or 5 × 10ⁿ. */
export function sliderStep(max: number): number {
  const raw = max / 100;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const nice = [1, 2, 5, 10].find((factor) => factor * magnitude >= raw) ?? 10;
  return nice * magnitude;
}

/** The search distance, with a slider, a number box or both, between 0 and `max` (in `unit`). */
export function DistanceInput({
  kind,
  unit,
  max,
  value,
  onChange,
}: {
  kind: DistanceInputKind;
  unit: DistanceUnit;
  max: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const { t } = useWidgetTranslation();
  const id = useId();
  // What the number box shows while typing, which may be briefly invalid.
  const [draft, setDraft] = useState<string | null>(null);
  const label = t('distance', { unit: t(`units.${unit}`) });
  const step = sliderStep(max);
  // Slider values are multiples of `step`: drop floating point noise such as 0.30000000000000004.
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));

  const commit = (text: string): void => {
    const parsed = Number(text);
    if (text.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) onChange(Math.min(max, parsed));
    setDraft(null);
  };

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex items-center gap-3">
        {kind !== 'number' && (
          <Slider
            aria-label={label}
            min={0}
            max={max}
            step={step}
            value={[value]}
            onValueChange={([next]) => next !== undefined && onChange(Number(next.toFixed(decimals)))}
          />
        )}
        {kind !== 'slider' ? (
          <Input
            id={id}
            type="number"
            inputMode="decimal"
            min={0}
            max={max}
            step="any"
            value={draft ?? String(value)}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={(event) => commit(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commit(event.currentTarget.value);
            }}
            className="h-8 w-24 shrink-0 tabular-nums"
          />
        ) : (
          <output id={id} className="w-20 shrink-0 text-right text-sm tabular-nums">
            {value}
          </output>
        )}
      </div>
    </div>
  );
}
