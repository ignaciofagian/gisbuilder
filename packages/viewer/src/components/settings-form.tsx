import { CircleAlertIcon } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { SettingsIssue } from '@/core/widgets/settings';
import { getFeatureLayerInfo, type FieldInfo } from '@/lib/arcgis-rest';
import { cn } from '@/lib/utils';

/*
 * Building blocks of the widgets' settings pages in the app builder: labelled
 * rows, validation messages and the fields of an ArcGIS layer.
 */

export function Row({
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

export function Issues({ issues }: { issues: readonly SettingsIssue[] }) {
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

export function NumberInput({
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

interface FieldsState {
  url?: string;
  fields?: FieldInfo[];
  error?: string;
}

/** A layer endpoint of an ArcGIS service, such as `.../FeatureServer/0` or `.../MapServer/2`. */
export const LAYER_URL = /^https?:\/\/.+\/(FeatureServer|MapServer)\/\d+\/?$/i;

/** Pause after the last keystroke in the URL field before reading the layer. */
const READ_DELAY_MS = 500;

/**
 * The fields of an ArcGIS layer, read from its service, for the field
 * pickers. The layer is read once the URL looks complete and the user has
 * stopped typing, not on every keystroke.
 */
export function useLayerFields(url: string | undefined): {
  fields?: FieldInfo[];
  error?: string;
  loading: boolean;
} {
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
export function isGeometryField(name: string): boolean {
  return /^shape([._]|$)/i.test(name) || /\.(shape|st_area|st_length)/i.test(name);
}

/** `Alias (NAME)` when the field has a distinct alias, else its name. */
export function fieldLabel(field: FieldInfo): string {
  return field.alias && field.alias !== field.name ? `${field.alias} (${field.name})` : field.name;
}
