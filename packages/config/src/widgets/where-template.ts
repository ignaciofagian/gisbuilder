import { z } from 'zod';

/*
 * Where-clause templates shared by the query and filter widgets.
 *
 * A template is a SQL where clause (ArcGIS standardized SQL) that may contain
 * `{name}` placeholders. Each placeholder refers to a parameter the user is
 * asked for, and is replaced by a complete, parenthesized predicate built from
 * the parameter's `field`, the chosen operator and the user's value(s), e.g.
 * `{state}` becomes `(UPPER(STATE_NAME) LIKE '%NEW%' ESCAPE '\')`. User values
 * are always emitted as escaped SQL literals, never as raw SQL. An optional
 * parameter left empty becomes `(1=1)`.
 *
 * Placeholder names match `[A-Za-z_][A-Za-z0-9_]*`; any other braces are kept
 * verbatim.
 */

/** Matches `{name}` placeholders in a where template. */
export const WHERE_PLACEHOLDER_PATTERN = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

/** Names of the placeholders used in a where template, in order of first use. */
export function wherePlaceholders(where: string): string[] {
  return [...new Set([...where.matchAll(WHERE_PLACEHOLDER_PATTERN)].map((match) => match[1] ?? ''))];
}

const ParameterNameSchema = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, 'Parameter names may only contain letters, digits and "_"');

/** A field name as used in SQL (letters, digits, "_" and "." for qualified names). */
export const SqlFieldNameSchema = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_.]*$/, 'Field names may only contain letters, digits, "_" and "."');

const parameterBase = {
  /** Placeholder name: `{name}` in the where template. */
  name: ParameterNameSchema,
  /** Label of the input shown to the user. */
  label: z.string().min(1),
  /** Attribute field the predicate tests. */
  field: SqlFieldNameSchema,
  /** When false, an empty value disables the predicate (`1=1`). */
  required: z.boolean().default(true),
  /** Help text shown below the input. */
  hint: z.string().optional(),
};

export const StringOperatorSchema = z.enum(['is', 'is-not', 'contains', 'starts-with', 'ends-with']);
export const NumberOperatorSchema = z.enum(['eq', 'ne', 'lt', 'lte', 'gt', 'gte', 'between']);
export const DateOperatorSchema = z.enum(['on', 'before', 'after', 'between']);
/** `YYYY-MM-DD`. */
const IsoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Dates must use the YYYY-MM-DD format');
const ListValueSchema = z.union([z.string(), z.number()]);

export const StringParameterSchema = z.object({
  ...parameterBase,
  type: z.literal('string'),
  /** Operators offered to the user; the first one is the default. A single operator shows no picker. */
  operators: z.array(StringOperatorSchema).min(1).default(['is']),
  /** Case-sensitive comparison. Case-insensitive comparisons wrap the field in `UPPER()`. */
  caseSensitive: z.boolean().default(false),
  defaultValue: z.string().optional(),
  placeholder: z.string().optional(),
});

export const NumberParameterSchema = z.object({
  ...parameterBase,
  type: z.literal('number'),
  operators: z.array(NumberOperatorSchema).min(1).default(['eq']),
  defaultValue: z.number().optional(),
  /** Upper bound default of the `between` operator. */
  defaultValueTo: z.number().optional(),
  /** Step of the number input. */
  step: z.number().positive().optional(),
});

export const DateParameterSchema = z.object({
  ...parameterBase,
  type: z.literal('date'),
  operators: z.array(DateOperatorSchema).min(1).default(['on']),
  defaultValue: IsoDateSchema.optional(),
  defaultValueTo: IsoDateSchema.optional(),
});

export const ListOptionSchema = z.object({
  value: ListValueSchema,
  label: z.string().optional(),
});

export const ListParameterSchema = z
  .object({
    ...parameterBase,
    type: z.literal('list'),
    /**
     * Where the choices come from: the field's coded-value `domain` (ArcGIS
     * layers), the field's `unique` values, or the `static` `options` below.
     */
    source: z.enum(['domain', 'unique', 'static']).default('unique'),
    options: z.array(ListOptionSchema).optional(),
    /** Allows picking several values (`IN (...)`). */
    multiple: z.boolean().default(false),
    defaultValue: z.union([ListValueSchema, z.array(ListValueSchema)]).optional(),
  })
  .refine((parameter) => parameter.source !== 'static' || (parameter.options?.length ?? 0) > 0, {
    message: 'Static list parameters need "options"',
    path: ['options'],
  });

export const WhereParameterSchema = z.discriminatedUnion('type', [
  StringParameterSchema,
  NumberParameterSchema,
  DateParameterSchema,
  ListParameterSchema,
]);

/** Fields shared by every where template definition (query, filter). */
export const whereTemplateShape = {
  /** SQL where clause with optional `{name}` placeholders. */
  where: z.string().min(1).default('1=1'),
  /** Values asked from the user, referenced by `{name}` in `where`. */
  parameters: z.array(WhereParameterSchema).default([]),
};

/** Checks that parameter names are unique and that every placeholder refers to a parameter. */
export function refineWhereTemplate(
  template: { where: string; parameters: readonly { name: string }[] },
  context: z.RefinementCtx,
): void {
  const names = new Set<string>();
  template.parameters.forEach((parameter, index) => {
    if (names.has(parameter.name)) {
      context.addIssue({
        code: 'custom',
        message: `Duplicate parameter "${parameter.name}"`,
        path: ['parameters', index, 'name'],
      });
    }
    names.add(parameter.name);
  });
  for (const placeholder of wherePlaceholders(template.where)) {
    if (!names.has(placeholder)) {
      context.addIssue({
        code: 'custom',
        message: `"{${placeholder}}" does not match any parameter`,
        path: ['where'],
      });
    }
  }
}

export type StringOperator = z.infer<typeof StringOperatorSchema>;
export type NumberOperator = z.infer<typeof NumberOperatorSchema>;
export type DateOperator = z.infer<typeof DateOperatorSchema>;
export type WhereParameter = z.infer<typeof WhereParameterSchema>;
export type WhereParameterOperator = StringOperator | NumberOperator | DateOperator;
export type ListOption = z.infer<typeof ListOptionSchema>;
