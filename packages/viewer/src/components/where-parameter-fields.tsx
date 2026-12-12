import type { ListOption, WhereParameter, WhereParameterOperator } from '@ignaciofagian/gisbuilder-config';
import { LoaderCircleIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useCoreTranslation, type Translate } from '@/core/i18n';
import { errorMessage, isAbortError } from '@/lib/async';
import { cn } from '@/lib/utils';
import type { ParameterInput, ParameterInputs, ParameterScalar } from '@/lib/where-template';

type ListParameter = Extract<WhereParameter, { type: 'list' }>;

/** Comparison operators shown as symbols, the same in every language. */
const OPERATOR_SYMBOLS: Partial<Record<WhereParameterOperator, string>> = {
  eq: '=',
  ne: '≠',
  lt: '<',
  lte: '≤',
  gt: '>',
  gte: '≥',
};

function operatorLabel(operator: WhereParameterOperator, t: Translate): string {
  const symbol = OPERATOR_SYMBOLS[operator];
  if (symbol) return symbol;
  switch (operator) {
    case 'is-not':
      return t('whereParameters.operators.isNot');
    case 'starts-with':
      return t('whereParameters.operators.startsWith');
    case 'ends-with':
      return t('whereParameters.operators.endsWith');
    case 'contains':
      return t('whereParameters.operators.contains');
    case 'between':
      return t('whereParameters.operators.between');
    case 'on':
      return t('whereParameters.operators.on');
    case 'before':
      return t('whereParameters.operators.before');
    case 'after':
      return t('whereParameters.operators.after');
    default:
      return t('whereParameters.operators.is');
  }
}

export interface WhereParameterFieldsProps {
  parameters: readonly WhereParameter[];
  inputs: ParameterInputs;
  onChange: (name: string, input: ParameterInput) => void;
  /** Choices of a `list` parameter (domain, unique or static values). */
  loadOptions: (parameter: ListParameter) => Promise<ListOption[]>;
  /** Names of parameters to flag as invalid (missing or unusable values). */
  invalid?: readonly string[];
  disabled?: boolean;
}

/**
 * Inputs for the ask-for-value parameters of a where template (query and
 * filter widgets): an operator picker when several are offered, and one
 * input (two for ranges) matching the parameter type.
 */
export function WhereParameterFields({
  parameters,
  inputs,
  onChange,
  loadOptions,
  invalid = [],
  disabled,
}: WhereParameterFieldsProps) {
  return (
    <div className="space-y-3">
      {parameters.map((parameter) => (
        <ParameterField
          key={parameter.name}
          parameter={parameter}
          input={
            inputs[parameter.name] ?? {
              operator: parameter.type === 'list' ? 'is' : (parameter.operators[0] ?? 'is'),
            }
          }
          onChange={(input) => onChange(parameter.name, input)}
          loadOptions={loadOptions}
          invalid={invalid.includes(parameter.name)}
          disabled={disabled}
        />
      ))}
    </div>
  );
}

interface ParameterFieldProps {
  parameter: WhereParameter;
  input: ParameterInput;
  onChange: (input: ParameterInput) => void;
  loadOptions: (parameter: ListParameter) => Promise<ListOption[]>;
  invalid: boolean;
  disabled: boolean | undefined;
}

function ParameterField({ parameter, input, onChange, loadOptions, invalid, disabled }: ParameterFieldProps) {
  const id = useId();
  const { t } = useCoreTranslation();
  const hintId = `${id}-hint`;
  const operators: readonly WhereParameterOperator[] = parameter.type === 'list' ? [] : parameter.operators;
  const describedBy = parameter.hint ? hintId : undefined;
  const scalar = Array.isArray(input.value) ? undefined : (input.value as ParameterScalar | undefined);

  return (
    <div className="space-y-1.5" role="group" aria-labelledby={`${id}-label`}>
      <Label id={`${id}-label`} htmlFor={id} className="text-xs font-medium">
        {parameter.label}
        {!parameter.required && (
          <span className="font-normal text-muted-foreground">{t('whereParameters.optional')}</span>
        )}
      </Label>
      <div className="flex flex-wrap items-center gap-1.5">
        {operators.length > 1 && (
          <Select
            value={input.operator}
            onValueChange={(operator) => onChange({ ...input, operator: operator as WhereParameterOperator })}
            disabled={disabled}
          >
            <SelectTrigger
              size="sm"
              className="w-28"
              aria-label={t('whereParameters.operatorLabel', { label: parameter.label })}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {operators.map((operator) => (
                <SelectItem key={operator} value={operator}>
                  {operatorLabel(operator, t)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {operators.length === 1 && operators[0] !== 'is' && operators[0] !== 'on' && (
          <span className="px-1 text-xs text-muted-foreground">{operatorLabel(operators[0] ?? 'is', t)}</span>
        )}

        {parameter.type === 'list' ? (
          <ListInput
            id={id}
            parameter={parameter}
            input={input}
            onChange={onChange}
            loadOptions={loadOptions}
            invalid={invalid}
            disabled={disabled}
            describedBy={describedBy}
          />
        ) : (
          <>
            <Input
              id={id}
              className="h-8 min-w-24 flex-1"
              type={parameter.type === 'number' ? 'number' : parameter.type === 'date' ? 'date' : 'text'}
              inputMode={parameter.type === 'number' ? 'decimal' : undefined}
              step={parameter.type === 'number' ? (parameter.step ?? 'any') : undefined}
              placeholder={parameter.type === 'string' ? parameter.placeholder : undefined}
              value={scalar ?? ''}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              disabled={disabled}
              onChange={(event) => onChange({ ...input, value: event.target.value })}
            />
            {input.operator === 'between' && (
              <>
                <span className="text-xs text-muted-foreground">{t('whereParameters.and')}</span>
                <Input
                  className="h-8 min-w-24 flex-1"
                  type={parameter.type === 'date' ? 'date' : 'number'}
                  step={parameter.type === 'number' ? (parameter.step ?? 'any') : undefined}
                  aria-label={t('whereParameters.upperBound', { label: parameter.label })}
                  value={input.valueTo ?? ''}
                  aria-invalid={invalid || undefined}
                  disabled={disabled}
                  onChange={(event) => onChange({ ...input, valueTo: event.target.value })}
                />
              </>
            )}
          </>
        )}
      </div>
      {parameter.hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {parameter.hint}
        </p>
      )}
    </div>
  );
}

type OptionsState =
  { status: 'loading' } | { status: 'ready'; options: ListOption[] } | { status: 'error'; error: string };

function useListOptions(
  parameter: ListParameter,
  loadOptions: (parameter: ListParameter) => Promise<ListOption[]>,
): OptionsState {
  // Results are tagged with the parameter they belong to, so a new parameter reads as loading.
  const [state, setState] = useState<{ parameter: ListParameter; result: OptionsState } | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadOptions(parameter)
      .then((options) => !cancelled && setState({ parameter, result: { status: 'ready', options } }))
      .catch((error: unknown) => {
        if (!cancelled && !isAbortError(error))
          setState({ parameter, result: { status: 'error', error: errorMessage(error) } });
      });
    return () => {
      cancelled = true;
    };
  }, [parameter, loadOptions]);
  return state?.parameter === parameter ? state.result : { status: 'loading' };
}

/** Select values are strings; options keep their original type (numbers stay unquoted in SQL). */
const optionKey = (value: ParameterScalar): string => `${typeof value}:${value}`;
/** Select item of optional single-value lists that clears the value. */
const ANY_KEY = '__any__';

interface ListInputProps {
  id: string;
  parameter: ListParameter;
  input: ParameterInput;
  onChange: (input: ParameterInput) => void;
  loadOptions: (parameter: ListParameter) => Promise<ListOption[]>;
  invalid: boolean;
  disabled: boolean | undefined;
  describedBy: string | undefined;
}

function ListInput({
  id,
  parameter,
  input,
  onChange,
  loadOptions,
  invalid,
  disabled,
  describedBy,
}: ListInputProps) {
  const state = useListOptions(parameter, loadOptions);
  const { t } = useCoreTranslation();

  if (state.status === 'loading') {
    return (
      <p className="flex h-8 items-center gap-2 text-xs text-muted-foreground" role="status">
        <LoaderCircleIcon className="size-3.5 animate-spin" aria-hidden="true" />{' '}
        {t('whereParameters.loadingValues')}
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <p role="alert" className="text-xs text-destructive">
        {t('whereParameters.loadError', { message: state.error })}
      </p>
    );
  }
  if (state.options.length === 0) {
    return <p className="text-xs text-muted-foreground">{t('whereParameters.noValues')}</p>;
  }

  const selected = (
    Array.isArray(input.value)
      ? input.value
      : input.value === undefined || input.value === ''
        ? []
        : [input.value]
  ) as ParameterScalar[];
  const selectedKeys = new Set(selected.map(optionKey));

  if (parameter.multiple) {
    const toggle = (value: ParameterScalar, checked: boolean): void => {
      const next = checked
        ? [...selected, value]
        : selected.filter((candidate) => optionKey(candidate) !== optionKey(value));
      onChange({ ...input, value: next });
    };
    return (
      <ScrollArea
        className={cn('max-h-40 w-full rounded-md border', invalid && 'border-destructive')}
        aria-describedby={describedBy}
      >
        <ul className="space-y-0.5 p-1.5" id={id} aria-label={parameter.label}>
          {state.options.map((option) => {
            const optionId = `${id}-${optionKey(option.value)}`;
            return (
              <li
                key={optionKey(option.value)}
                className="flex items-center gap-2 rounded px-1.5 py-1 hover:bg-accent/60"
              >
                <Checkbox
                  id={optionId}
                  checked={selectedKeys.has(optionKey(option.value))}
                  disabled={disabled}
                  onCheckedChange={(checked) => toggle(option.value, checked === true)}
                />
                <Label htmlFor={optionId} className="flex-1 text-xs font-normal">
                  {option.label ?? String(option.value)}
                </Label>
              </li>
            );
          })}
        </ul>
      </ScrollArea>
    );
  }

  const byKey = new Map(state.options.map((option) => [optionKey(option.value), option.value]));
  return (
    <Select
      value={selected[0] === undefined ? (parameter.required ? '' : ANY_KEY) : optionKey(selected[0])}
      onValueChange={(key) => onChange({ ...input, value: byKey.get(key) ?? '' })}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        size="sm"
        className="min-w-40 flex-1"
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      >
        <SelectValue placeholder={t('whereParameters.chooseValue')} />
      </SelectTrigger>
      <SelectContent>
        {!parameter.required && <SelectItem value={ANY_KEY}>{t('whereParameters.any')}</SelectItem>}
        {state.options.map((option) => (
          <SelectItem key={optionKey(option.value)} value={optionKey(option.value)}>
            {option.label ?? String(option.value)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
