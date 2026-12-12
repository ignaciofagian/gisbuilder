import { z } from 'zod';
import type { Translate } from '@/core/i18n';
import type { EditField } from './fields';

/** Raw form state: text inputs hold strings, switches hold booleans. */
export type FormValues = Record<string, string | boolean>;

/** Typed attribute values produced by a valid form. */
export type AttributeValues = Record<string, string | number | boolean | null>;

const INTEGER = /^[-+]?\d+$/;
const DECIMAL = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function requiredMessage(field: EditField, t: Translate): string {
  return t('form.required', { label: field.label });
}

function textSchema(field: EditField, t: Translate) {
  return z.string().transform((value, ctx) => {
    const text = value.trim();
    if (text === '') {
      if (!field.nullable) ctx.addIssue({ code: 'custom', message: requiredMessage(field, t) });
      return null;
    }
    if (field.maxLength !== undefined && text.length > field.maxLength) {
      ctx.addIssue({ code: 'custom', message: t('form.maxLength', { count: field.maxLength }) });
    }
    return text;
  });
}

function numberSchema(field: EditField, t: Translate) {
  const pattern = field.type === 'integer' ? INTEGER : DECIMAL;
  return z.string().transform((value, ctx) => {
    const text = value.trim().replace(',', '.');
    if (text === '') {
      if (!field.nullable) ctx.addIssue({ code: 'custom', message: requiredMessage(field, t) });
      return null;
    }
    if (!pattern.test(text)) {
      ctx.addIssue({
        code: 'custom',
        message: field.type === 'integer' ? t('form.integer') : t('form.number'),
      });
      return null;
    }
    const number = Number(text);
    if (field.range && (number < field.range[0] || number > field.range[1])) {
      ctx.addIssue({
        code: 'custom',
        message: t('form.range', { min: field.range[0], max: field.range[1] }),
      });
    }
    return number;
  });
}

function dateSchema(field: EditField, t: Translate) {
  return z.string().transform((value, ctx) => {
    if (value === '') {
      if (!field.nullable) ctx.addIssue({ code: 'custom', message: requiredMessage(field, t) });
      return null;
    }
    const time = ISO_DATE.test(value) ? Date.parse(`${value}T00:00:00Z`) : Number.NaN;
    if (Number.isNaN(time)) {
      ctx.addIssue({ code: 'custom', message: t('form.date') });
      return null;
    }
    // ArcGIS stores dates as epoch milliseconds (UTC).
    return time;
  });
}

function codedValueSchema(field: EditField, t: Translate) {
  const codes = new Map((field.codedValues ?? []).map((entry) => [String(entry.code), entry.code]));
  return z.string().transform((value, ctx) => {
    if (value === '') {
      if (!field.nullable) ctx.addIssue({ code: 'custom', message: requiredMessage(field, t) });
      return null;
    }
    if (!codes.has(value)) {
      ctx.addIssue({ code: 'custom', message: t('form.codedValue') });
      return null;
    }
    return codes.get(value) ?? null;
  });
}

function fieldSchema(field: EditField, t: Translate) {
  if (field.codedValues && field.codedValues.length > 0) return codedValueSchema(field, t);
  switch (field.type) {
    case 'boolean':
      return z.boolean();
    case 'integer':
    case 'double':
      return numberSchema(field, t);
    case 'date':
      return dateSchema(field, t);
    case 'string':
      return textSchema(field, t);
  }
}

/**
 * Zod schema validating the form of the given fields and converting it to
 * typed attributes. `t` translates the validation messages (`form.*` keys).
 */
export function buildFormSchema(
  fields: readonly EditField[],
  t: Translate,
): z.ZodType<AttributeValues, FormValues> {
  return z.object(
    Object.fromEntries(fields.map((field) => [field.name, fieldSchema(field, t)])),
  ) as unknown as z.ZodType<AttributeValues, FormValues>;
}

function toDateInput(value: unknown): string {
  const date = typeof value === 'number' || typeof value === 'string' ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : '';
}

/** Initial form values from feature attributes (case-insensitive lookup, like ArcGIS). */
export function toFormValues(
  fields: readonly EditField[],
  attributes: Readonly<Record<string, unknown>>,
): FormValues {
  const keys = new Map(Object.keys(attributes).map((key) => [key.toLowerCase(), key]));
  return Object.fromEntries(
    fields.map((field) => {
      const key = keys.get(field.name.toLowerCase());
      const value = key === undefined ? undefined : attributes[key];
      if (field.type === 'boolean' && !field.codedValues?.length) return [field.name, value === true];
      if (value === null || value === undefined) return [field.name, ''];
      if (field.type === 'date') return [field.name, toDateInput(value)];
      return [field.name, String(value)];
    }),
  );
}
