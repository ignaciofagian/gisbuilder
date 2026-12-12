import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useMemo, type ReactNode } from 'react';
import { Controller, useForm, type Control } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useWidgetTranslation } from '@/core/i18n';
import type { EditField } from './fields';
import { buildFormSchema, toFormValues, type AttributeValues, type FormValues } from './form-schema';

/** Radix Select items cannot use an empty value, so "no value" gets a sentinel. */
const NO_VALUE = '__no-value__';

export interface FeatureFormProps {
  /** `id` of the <form>, so buttons outside of it can submit it. */
  formId: string;
  fields: readonly EditField[];
  attributes: Readonly<Record<string, unknown>>;
  disabled: boolean;
  onSubmit: (attributes: AttributeValues) => void;
  /** Rendered after the fields (e.g. a reset button), with access to the form reset. */
  footer?: (reset: () => void, dirty: boolean) => ReactNode;
}

/**
 * Attribute form generated from field metadata. Validation and conversion to
 * typed values come from a zod schema built for the same fields.
 */
export function FeatureForm({ formId, fields, attributes, disabled, onSubmit, footer }: FeatureFormProps) {
  const { t } = useWidgetTranslation();
  const schema = useMemo(() => buildFormSchema(fields, t), [fields, t]);
  const defaultValues = useMemo(() => toFormValues(fields, attributes), [fields, attributes]);
  const form = useForm<FormValues, unknown, AttributeValues>({
    resolver: zodResolver(schema),
    defaultValues,
  });
  const { errors, isDirty } = form.formState;

  if (fields.length === 0) {
    return (
      <form id={formId} onSubmit={form.handleSubmit(onSubmit)}>
        <p className="text-sm text-muted-foreground">{t('form.noAttributes')}</p>
      </form>
    );
  }

  return (
    <form id={formId} className="space-y-3" noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <fieldset disabled={disabled} className="space-y-3">
        {fields.map((field) => (
          <FieldControl
            key={field.name}
            field={field}
            control={form.control}
            error={errors[field.name]?.message}
          />
        ))}
      </fieldset>
      {footer?.(() => form.reset(defaultValues), isDirty)}
    </form>
  );
}

function FieldControl({
  field,
  control,
  error,
}: {
  field: EditField;
  control: Control<FormValues, unknown, AttributeValues>;
  error?: string | undefined;
}) {
  const id = useId();
  const { t } = useWidgetTranslation();
  const errorId = `${id}-error`;
  const describedBy = error ? errorId : undefined;
  const label = (
    <Label htmlFor={id} className="text-xs">
      {field.label}
      {!field.nullable && (
        <span className="text-destructive" aria-hidden="true">
          *
        </span>
      )}
    </Label>
  );

  return (
    <div className="space-y-1">
      <Controller
        name={field.name}
        control={control}
        render={({ field: input }) => {
          if (field.codedValues?.length) {
            const value = typeof input.value === 'string' && input.value !== '' ? input.value : NO_VALUE;
            return (
              <>
                {label}
                <Select value={value} onValueChange={(next) => input.onChange(next === NO_VALUE ? '' : next)}>
                  <SelectTrigger
                    id={id}
                    className="w-full"
                    aria-invalid={Boolean(error)}
                    aria-describedby={describedBy}
                    onBlur={input.onBlur}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {field.nullable && <SelectItem value={NO_VALUE}>{t('form.noValue')}</SelectItem>}
                    {field.codedValues.map((entry) => (
                      <SelectItem key={String(entry.code)} value={String(entry.code)}>
                        {entry.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            );
          }
          if (field.type === 'boolean') {
            return (
              <div className="flex items-center justify-between gap-3 py-1">
                {label}
                <Switch
                  id={id}
                  checked={input.value === true}
                  onCheckedChange={input.onChange}
                  onBlur={input.onBlur}
                />
              </div>
            );
          }
          const numeric = field.type === 'integer' || field.type === 'double';
          return (
            <>
              {label}
              <Input
                id={id}
                ref={input.ref}
                name={input.name}
                value={typeof input.value === 'string' ? input.value : ''}
                onChange={input.onChange}
                onBlur={input.onBlur}
                type={field.type === 'date' ? 'date' : 'text'}
                inputMode={numeric ? (field.type === 'integer' ? 'numeric' : 'decimal') : undefined}
                maxLength={field.maxLength}
                aria-invalid={Boolean(error)}
                aria-describedby={describedBy}
                autoComplete="off"
                className={numeric ? 'tabular-nums' : undefined}
              />
            </>
          );
        }}
      />
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
