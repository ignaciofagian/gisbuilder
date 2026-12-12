import { CheckIcon } from 'lucide-react';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { WidgetSettingsProps } from '@/core/widgets/settings';
import { cn } from '@/lib/utils';
import { Field } from '~/components/form';

/** The subset of JSON Schema this form understands. */
interface JsonSchema {
  type?: string | string[];
  enum?: unknown[];
  default?: unknown;
  description?: string;
  minimum?: number;
  maximum?: number;
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
}

/** `includeHiddenLayers` → `Include hidden layers`. */
export function humanize(key: string): string {
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]/g, ' ')
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const TEXTAREA_CLASS =
  'min-h-24 w-full rounded-md border border-input bg-transparent px-3 py-2 font-mono text-xs shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive';

/** A JSON text box for values the form cannot show as simple fields (lists of objects, unions…). */
function JsonField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: unknown;
  onChange: (value: unknown) => void;
}) {
  const shown = value === undefined ? '' : JSON.stringify(value, null, 2);
  const [text, setText] = useState(shown);
  const [invalid, setInvalid] = useState(false);
  // Follow changes made elsewhere (undo, redo, another field): show the new value.
  const [lastShown, setLastShown] = useState(shown);
  if (shown !== lastShown) {
    setLastShown(shown);
    setText(shown);
    setInvalid(false);
  }
  return (
    <textarea
      id={id}
      className={TEXTAREA_CLASS}
      value={text}
      aria-invalid={invalid}
      placeholder="Not set"
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        // Unchanged text: no new history step.
        if (text === shown) return setInvalid(false);
        if (text.trim() === '') return onChange(undefined);
        try {
          onChange(JSON.parse(text));
          setInvalid(false);
        } catch {
          setInvalid(true);
        }
      }}
    />
  );
}

function CheckList({
  options,
  value,
  onChange,
}: {
  options: readonly { value: string; label: string }[];
  value: readonly string[] | undefined;
  onChange: (value: string[] | undefined) => void;
}) {
  const selected = new Set(value ?? []);
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const on = selected.has(option.value);
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={on}
            onClick={() => {
              const next = on
                ? [...selected].filter((item) => item !== option.value)
                : [...selected, option.value];
              onChange(next);
            }}
            className={cn(
              'flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              on ? 'border-primary bg-primary/10 text-primary' : 'hover:bg-accent',
            )}
          >
            {on && <CheckIcon className="size-3" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Settings form generated from a widget's config schema, for widgets without
 * a settings page of their own. It covers flat options (switches, numbers,
 * texts, choices, layer and basemap lists); anything else is edited as JSON.
 */
export function GenericSettingsForm({
  schema,
  value,
  onChange,
  issues,
  context,
}: WidgetSettingsProps & { schema: z.ZodType }) {
  const jsonSchema = useMemo(
    () => z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as JsonSchema,
    [schema],
  );
  const properties = Object.entries(jsonSchema.properties ?? {});
  if (properties.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        This widget has nothing to configure. It is ready to use.
      </p>
    );
  }

  const set = (key: string, next: unknown): void => {
    const copy: Record<string, unknown> = { ...value };
    if (next === undefined) delete copy[key];
    else copy[key] = next;
    onChange(copy);
  };
  const errorOf = (key: string): string | undefined => issues.find((issue) => issue.path[0] === key)?.message;

  const layerOptions = context.layers.map((layer) => ({ value: layer.id, label: layer.title }));
  const basemapOptions = context.basemaps.map((basemap) => ({ value: basemap.id, label: basemap.title }));

  return (
    <div className="space-y-4">
      {properties.map(([key, property]) => {
        const current = value[key];
        const label = humanize(key);
        const hint = property.description;
        const error = errorOf(key);
        const type = Array.isArray(property.type)
          ? property.type.find((candidate) => candidate !== 'null')
          : property.type;

        if (type === 'boolean') {
          return (
            <Field key={key} label={label} hint={hint} error={error} inline>
              {(id) => (
                <Switch
                  id={id}
                  checked={
                    (current as boolean | undefined) ?? (property.default as boolean | undefined) ?? false
                  }
                  onCheckedChange={(checked) => set(key, checked)}
                />
              )}
            </Field>
          );
        }
        if (property.enum && property.enum.every((option) => typeof option === 'string')) {
          return (
            <Field key={key} label={label} hint={hint} error={error}>
              {(id) => (
                <Select
                  value={(current as string | undefined) ?? (property.default as string | undefined)}
                  onValueChange={(next) => set(key, next)}
                >
                  <SelectTrigger id={id} className="w-full">
                    <SelectValue placeholder="Choose…" />
                  </SelectTrigger>
                  <SelectContent>
                    {(property.enum as string[]).map((option) => (
                      <SelectItem key={option} value={option}>
                        {humanize(option)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          );
        }
        if (type === 'number' || type === 'integer') {
          return (
            <Field key={key} label={label} hint={hint} error={error}>
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={property.minimum}
                  max={property.maximum}
                  step={type === 'integer' ? 1 : 'any'}
                  placeholder={
                    property.default !== undefined ? `Default: ${String(property.default)}` : undefined
                  }
                  value={(current as number | undefined) ?? ''}
                  aria-invalid={error !== undefined}
                  onChange={(event) =>
                    set(key, event.target.value === '' ? undefined : Number(event.target.value))
                  }
                />
              )}
            </Field>
          );
        }
        if (type === 'string') {
          const long = /content|html|description|template/i.test(key);
          return (
            <Field key={key} label={label} hint={hint} error={error}>
              {(id) =>
                long ? (
                  <textarea
                    id={id}
                    className={cn(TEXTAREA_CLASS, 'font-sans text-sm')}
                    value={(current as string | undefined) ?? ''}
                    placeholder={
                      typeof property.default === 'string' && property.default ? property.default : undefined
                    }
                    onChange={(event) => set(key, event.target.value || undefined)}
                  />
                ) : (
                  <Input
                    id={id}
                    value={(current as string | undefined) ?? ''}
                    placeholder={typeof property.default === 'string' ? property.default : undefined}
                    aria-invalid={error !== undefined}
                    onChange={(event) => set(key, event.target.value || undefined)}
                  />
                )
              }
            </Field>
          );
        }
        if (type === 'array' && property.items?.enum?.every((option) => typeof option === 'string')) {
          return (
            <Field key={key} label={label} hint={hint} error={error}>
              {() => (
                <CheckList
                  options={(property.items!.enum as string[]).map((option) => ({
                    value: option,
                    label: humanize(option),
                  }))}
                  value={(current as string[] | undefined) ?? (property.default as string[] | undefined)}
                  onChange={(next) => set(key, next)}
                />
              )}
            </Field>
          );
        }
        // `layerIds` / `basemapIds`: pick from the app's own layers and basemaps.
        if (type === 'array' && /^(layer|basemap)Ids$/.test(key)) {
          const options = key === 'layerIds' ? layerOptions : basemapOptions;
          return (
            <Field
              key={key}
              label={label}
              hint={hint ?? 'Leave everything unselected to use all of them.'}
              error={error}
            >
              {() =>
                options.length > 0 ? (
                  <CheckList
                    options={options}
                    value={current as string[] | undefined}
                    onChange={(next) => {
                      // Ids of layers that are gone are not shown, so they cannot stay selected.
                      const known = next?.filter((id) => options.some((option) => option.value === id));
                      set(key, known && known.length > 0 ? known : undefined);
                    }}
                  />
                ) : (
                  <p className="text-xs text-muted-foreground">There are none in the app yet.</p>
                )
              }
            </Field>
          );
        }
        return (
          <Field key={key} label={label} hint={hint ?? 'Advanced: edit as JSON.'} error={error}>
            {(id) => <JsonField id={id} value={current} onChange={(next) => set(key, next)} />}
          </Field>
        );
      })}
    </div>
  );
}
