import type { LayerInput } from '@ignaciofagian/gisbuilder-config';
import type { ReactNode } from 'react';
import { CircleIcon, MinusIcon, SquareIcon, TypeIcon, WandSparklesIcon, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { ColorInput } from '~/components/ColorInput';
import { Field } from '~/components/form';
import { defaultStyle } from './layer-sources';

type StyleRule = NonNullable<LayerInput['style']>[number];
type Paint = Record<string, unknown>;

/**
 * A simple style editor for vector layers: color, width, size and opacity of
 * each drawing rule. Values driven by data (expressions, e.g. from an ArcGIS
 * renderer) are shown as such and can be replaced by a single value.
 */
export function StyleEditor({
  style,
  onChange,
}: {
  style: StyleRule[];
  onChange: (style: StyleRule[], key?: string) => void;
}) {
  const setPaint = (index: number, property: string, value: unknown): void =>
    onChange(
      style.map((rule, position) => {
        if (position !== index) return rule;
        const paint: Paint = { ...(rule.paint ?? {}) };
        if (value === undefined) delete paint[property];
        else paint[property] = value;
        return { ...rule, paint };
      }),
      `style.${index}.${property}`,
    );

  return (
    <div className="space-y-3">
      {style.map((rule, index) => (
        <RuleEditor
          key={`${rule.id}:${index}`}
          rule={rule}
          onPaint={(property, value) => setPaint(index, property, value)}
        />
      ))}
      <div className="flex items-center gap-1.5">
        <WandSparklesIcon className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="flex-1 text-[11px] text-muted-foreground">Start over with a simple style for</span>
        {(['point', 'line', 'polygon'] as const).map((geometry) => (
          <Button
            key={geometry}
            variant="outline"
            size="xs"
            onClick={() => onChange(defaultStyle(geometry) ?? [])}
          >
            {geometry === 'point' ? 'Points' : geometry === 'line' ? 'Lines' : 'Areas'}
          </Button>
        ))}
      </div>
    </div>
  );
}

const RULES: Record<string, { label: string; icon: LucideIcon }> = {
  fill: { label: 'Area fill', icon: SquareIcon },
  line: { label: 'Line', icon: MinusIcon },
  circle: { label: 'Points', icon: CircleIcon },
  symbol: { label: 'Labels and icons', icon: TypeIcon },
};

const isLiteral = (value: unknown): boolean =>
  value === undefined || typeof value === 'string' || typeof value === 'number';

function RuleEditor({
  rule,
  onPaint,
}: {
  rule: StyleRule;
  onPaint: (property: string, value: unknown) => void;
}) {
  const paint = (rule.paint ?? {}) as Paint;
  const meta = RULES[rule.type] ?? { label: rule.type, icon: SquareIcon };
  const Icon = meta.icon;

  const color = (property: string, label: string, fallback: string) => (
    <PaintField
      key={property}
      label={label}
      value={paint[property]}
      onReset={() => onPaint(property, fallback)}
    >
      {(id) => (
        <ColorInput
          id={id}
          compact
          value={paint[property] as string | undefined}
          fallback={fallback}
          onChange={(value) => onPaint(property, value)}
        />
      )}
    </PaintField>
  );
  const number = (property: string, label: string, fallback: number, max: number, step = 0.5) => (
    <PaintField
      key={property}
      label={label}
      value={paint[property]}
      onReset={() => onPaint(property, fallback)}
    >
      {(id) => (
        <div className="flex items-center gap-2">
          <Slider
            id={id}
            min={0}
            max={max}
            step={step}
            value={[(paint[property] as number | undefined) ?? fallback]}
            onValueChange={([value]) => onPaint(property, value)}
            className="flex-1"
          />
          <Input
            type="number"
            aria-label={label}
            min={0}
            step={step}
            value={(paint[property] as number | undefined) ?? ''}
            placeholder={String(fallback)}
            onChange={(event) =>
              onPaint(property, event.target.value === '' ? undefined : Number(event.target.value))
            }
            className="h-7 w-14 px-1.5 text-xs"
          />
        </div>
      )}
    </PaintField>
  );
  const opacity = (property: string, fallback = 1) => (
    <PaintField
      key={property}
      label={`Opacity · ${Math.round(((paint[property] as number | undefined) ?? fallback) * 100)}%`}
      value={paint[property]}
      onReset={() => onPaint(property, fallback)}
    >
      {(id) => (
        <Slider
          id={id}
          min={0}
          max={1}
          step={0.05}
          value={[(paint[property] as number | undefined) ?? fallback]}
          onValueChange={([value]) => onPaint(property, value)}
        />
      )}
    </PaintField>
  );

  const fields = (() => {
    switch (rule.type) {
      case 'fill':
        return [color('fill-color', 'Color', '#3b82f6'), opacity('fill-opacity')];
      case 'line':
        return [
          color('line-color', 'Color', '#1d4ed8'),
          number('line-width', 'Width', 1, 12),
          opacity('line-opacity'),
          <Field key="dash" label="Pattern" inline>
            {(id) => (
              <ToggleGroup
                id={id}
                type="single"
                size="sm"
                variant="outline"
                value={paint['line-dasharray'] ? 'dashed' : 'solid'}
                onValueChange={(value) =>
                  value && onPaint('line-dasharray', value === 'dashed' ? [3, 2] : undefined)
                }
              >
                <ToggleGroupItem value="solid" className="px-2 text-xs">
                  Solid
                </ToggleGroupItem>
                <ToggleGroupItem value="dashed" className="px-2 text-xs">
                  Dashed
                </ToggleGroupItem>
              </ToggleGroup>
            )}
          </Field>,
        ];
      case 'circle':
        return [
          color('circle-color', 'Color', '#2563eb'),
          number('circle-radius', 'Size', 5, 20),
          color('circle-stroke-color', 'Outline color', '#ffffff'),
          number('circle-stroke-width', 'Outline width', 1, 6),
          opacity('circle-opacity'),
        ];
      case 'symbol':
        return [
          color('text-color', 'Text color', '#111827'),
          color('text-halo-color', 'Halo color', '#ffffff'),
        ];
      default:
        return [
          <p key="other" className="text-[11px] text-muted-foreground">
            This kind of rule is edited in app.json.
          </p>,
        ];
    }
  })();

  return (
    <div className="rounded-md border">
      <div className="flex items-center gap-2 border-b bg-muted/40 px-2.5 py-1.5">
        <Icon className="size-3.5 text-muted-foreground" />
        <span className="text-xs font-medium">{meta.label}</span>
        {rule.filter !== undefined && (
          <span className="ml-auto text-[10px] text-muted-foreground">only some features</span>
        )}
      </div>
      <div className="space-y-2.5 p-2.5">{fields}</div>
    </div>
  );
}

/** A paint field, or a note when the value comes from the data and cannot be shown as one value. */
function PaintField({
  label,
  value,
  onReset,
  children,
}: {
  label: string;
  value: unknown;
  onReset: () => void;
  children: (id: string) => ReactNode;
}) {
  if (!isLiteral(value)) {
    return (
      <div className="flex min-h-8 items-center justify-between gap-2">
        <span className="text-xs font-medium">{label}</span>
        <span className="flex items-center gap-1.5">
          <span className="rounded bg-violet-500/10 px-1.5 py-0.5 text-[10px] font-medium text-violet-700 dark:text-violet-300">
            Varies by data
          </span>
          <Button variant="ghost" size="xs" className="text-[11px]" onClick={onReset}>
            Use one value
          </Button>
        </span>
      </div>
    );
  }
  return <Field label={label}>{children}</Field>;
}
