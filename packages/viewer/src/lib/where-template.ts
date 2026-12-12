import {
  WHERE_PLACEHOLDER_PATTERN,
  type WhereParameter,
  type WhereParameterOperator,
} from '@ignaciofagian/gisbuilder-config';
import { sqlNumber, sqlString } from './sql-where';

/*
 * Turns a where template (`{name}` placeholders, see `@ignaciofagian/gisbuilder-config`)
 * plus the user's input into a where clause. User values only ever end up
 * inside escaped SQL literals.
 */

export type ParameterScalar = string | number;

/** What the user entered for one parameter. Empty strings and empty arrays mean "no value". */
export interface ParameterInput {
  operator: WhereParameterOperator;
  value?: ParameterScalar | readonly ParameterScalar[];
  /** Upper bound of `between`. */
  valueTo?: ParameterScalar;
}

export type ParameterInputs = Readonly<Record<string, ParameterInput>>;

export type RenderedWhere = { ok: true; where: string } | { ok: false; missing: string[]; invalid: string[] };

const ALWAYS_TRUE = '1=1';
const FIELD_NAME = /^[A-Za-z_][A-Za-z0-9_.]*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const LIKE_ESCAPE = '\\';

class InvalidValueError extends Error {}

function field(name: string): string {
  // Field names come from the app config, but are re-checked as they are emitted verbatim.
  if (!FIELD_NAME.test(name)) throw new InvalidValueError(`Invalid field name "${name}"`);
  return name;
}

function isEmpty(value: ParameterInput['value']): boolean {
  if (value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  return typeof value === 'string' && value.trim() === '';
}

/** Escapes LIKE wildcards (and the escape character itself) in user text. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (char) => `${LIKE_ESCAPE}${char}`);
}

function toNumber(value: unknown): number {
  const number =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value.trim()) : Number.NaN;
  if (!Number.isFinite(number)) throw new InvalidValueError('Not a number');
  return number;
}

function toIsoDate(value: unknown): string {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) throw new InvalidValueError('Not a date');
  const time = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(time)) throw new InvalidValueError('Not a date');
  return value;
}

function nextDay(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function single(value: ParameterInput['value']): ParameterScalar {
  if (Array.isArray(value)) {
    const [first] = value as readonly ParameterScalar[];
    if (first === undefined) throw new InvalidValueError('Missing value');
    return first;
  }
  return value as ParameterScalar;
}

function stringPredicate(
  parameter: Extract<WhereParameter, { type: 'string' }>,
  input: ParameterInput,
): string {
  const raw = String(single(input.value)).trim();
  const text = parameter.caseSensitive ? raw : raw.toUpperCase();
  const target = parameter.caseSensitive ? field(parameter.field) : `UPPER(${field(parameter.field)})`;
  const like = (pattern: string): string =>
    `${target} LIKE ${sqlString(pattern)} ESCAPE ${sqlString(LIKE_ESCAPE)}`;
  switch (input.operator) {
    case 'is':
      return `${target} = ${sqlString(text)}`;
    case 'is-not':
      return `${target} <> ${sqlString(text)}`;
    case 'contains':
      return like(`%${escapeLike(text)}%`);
    case 'starts-with':
      return like(`${escapeLike(text)}%`);
    case 'ends-with':
      return like(`%${escapeLike(text)}`);
    default:
      throw new InvalidValueError(`Unsupported operator "${input.operator}"`);
  }
}

const NUMBER_OPERATORS: Record<string, string> = {
  eq: '=',
  ne: '<>',
  lt: '<',
  lte: '<=',
  gt: '>',
  gte: '>=',
};

function numberPredicate(
  parameter: Extract<WhereParameter, { type: 'number' }>,
  input: ParameterInput,
): string {
  const name = field(parameter.field);
  const value = sqlNumber(toNumber(single(input.value)));
  if (input.operator === 'between') {
    if (input.valueTo === undefined || input.valueTo === '')
      throw new InvalidValueError('Missing upper bound');
    const to = toNumber(input.valueTo);
    const [low, high] = [Number(value), to].sort((a, b) => a - b) as [number, number];
    return `${name} BETWEEN ${sqlNumber(low)} AND ${sqlNumber(high)}`;
  }
  const op = NUMBER_OPERATORS[input.operator];
  if (!op) throw new InvalidValueError(`Unsupported operator "${input.operator}"`);
  return `${name} ${op} ${value}`;
}

function datePredicate(parameter: Extract<WhereParameter, { type: 'date' }>, input: ParameterInput): string {
  const name = field(parameter.field);
  const day = toIsoDate(single(input.value));
  const literal = (isoDate: string): string => `DATE ${sqlString(isoDate)}`;
  switch (input.operator) {
    case 'on':
      return `${name} >= ${literal(day)} AND ${name} < ${literal(nextDay(day))}`;
    case 'before':
      return `${name} < ${literal(day)}`;
    case 'after':
      return `${name} >= ${literal(nextDay(day))}`;
    case 'between': {
      const to = toIsoDate(input.valueTo);
      const [from, until] = [day, to].sort();
      return `${name} >= ${literal(from ?? day)} AND ${name} < ${literal(nextDay(until ?? to))}`;
    }
    default:
      throw new InvalidValueError(`Unsupported operator "${input.operator}"`);
  }
}

function listLiteral(value: ParameterScalar): string {
  return typeof value === 'number' ? sqlNumber(value) : sqlString(value);
}

function listPredicate(parameter: Extract<WhereParameter, { type: 'list' }>, input: ParameterInput): string {
  const name = field(parameter.field);
  const values = (Array.isArray(input.value) ? input.value : [input.value]) as ParameterScalar[];
  if (values.length === 1 && values[0] !== undefined) return `${name} = ${listLiteral(values[0])}`;
  return `${name} IN (${values.map(listLiteral).join(', ')})`;
}

/** The predicate for one parameter, without parentheses. Throws `InvalidValueError` on bad input. */
function predicate(parameter: WhereParameter, input: ParameterInput): string {
  const allowed =
    parameter.type === 'list' || (parameter.operators as readonly string[]).includes(input.operator);
  if (!allowed) throw new InvalidValueError(`Operator "${input.operator}" is not allowed`);
  switch (parameter.type) {
    case 'string':
      return stringPredicate(parameter, input);
    case 'number':
      return numberPredicate(parameter, input);
    case 'date':
      return datePredicate(parameter, input);
    case 'list':
      return listPredicate(parameter, input);
  }
}

/**
 * Replaces every `{name}` placeholder with the predicate of its parameter.
 * Reports required parameters without a value (`missing`) and values that
 * cannot be used (`invalid`, e.g. text in a number parameter).
 */
export function renderWhereTemplate(
  where: string,
  parameters: readonly WhereParameter[],
  inputs: ParameterInputs,
): RenderedWhere {
  const byName = new Map(parameters.map((parameter) => [parameter.name, parameter]));
  const missing: string[] = [];
  const invalid: string[] = [];

  const rendered = where.replace(WHERE_PLACEHOLDER_PATTERN, (match, name: string) => {
    const parameter = byName.get(name);
    if (!parameter) {
      invalid.push(name);
      return match;
    }
    const input = inputs[name];
    if (!input || isEmpty(input.value)) {
      if (parameter.required) missing.push(name);
      return `(${ALWAYS_TRUE})`;
    }
    try {
      return `(${predicate(parameter, input)})`;
    } catch (error) {
      if (!(error instanceof InvalidValueError)) throw error;
      invalid.push(name);
      return match;
    }
  });

  if (missing.length > 0 || invalid.length > 0) return { ok: false, missing, invalid };
  return { ok: true, where: rendered };
}

/** Initial inputs of a set of parameters, from their configured defaults. */
export function defaultParameterInputs(
  parameters: readonly WhereParameter[],
): Record<string, ParameterInput> {
  return Object.fromEntries(
    parameters.map((parameter): [string, ParameterInput] => {
      const operator = parameter.type === 'list' ? 'is' : (parameter.operators[0] ?? 'is');
      switch (parameter.type) {
        case 'string':
          return [
            parameter.name,
            { operator, ...(parameter.defaultValue !== undefined ? { value: parameter.defaultValue } : {}) },
          ];
        case 'number':
        case 'date':
          return [
            parameter.name,
            {
              operator,
              ...(parameter.defaultValue !== undefined ? { value: parameter.defaultValue } : {}),
              ...(parameter.defaultValueTo !== undefined ? { valueTo: parameter.defaultValueTo } : {}),
            },
          ];
        case 'list':
          return [
            parameter.name,
            { operator, ...(parameter.defaultValue !== undefined ? { value: parameter.defaultValue } : {}) },
          ];
      }
    }),
  );
}
