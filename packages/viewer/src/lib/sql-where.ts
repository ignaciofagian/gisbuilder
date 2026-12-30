import type { ExpressionSpecification, FilterSpecification } from 'maplibre-gl';

/*
 * A small subset of SQL where clauses (ArcGIS standardized SQL), so layers
 * without a query server (GeoJSON) can be queried and filtered client side.
 *
 * Supported: comparisons (=, <>, !=, <, <=, >, >=), [NOT] LIKE with an
 * optional ESCAPE, [NOT] IN (...), IS [NOT] NULL, [NOT] BETWEEN ... AND ...,
 * AND, OR, NOT, parentheses, UPPER()/LOWER(), string, number and
 * DATE 'YYYY-MM-DD' / TIMESTAMP 'YYYY-MM-DD HH:MI:SS' literals.
 * Anything else throws an `UnsupportedWhereError`.
 */

export class UnsupportedWhereError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsupportedWhereError';
  }
}

// --- Literals -----------------------------------------------------------------

/** Quotes a string as a SQL literal, doubling single quotes (prevents injection). */
export function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/** A finite number as a SQL literal. Throws on NaN and infinities. */
export function sqlNumber(value: number): string {
  if (!Number.isFinite(value)) throw new Error(`Invalid number: ${value}`);
  return String(value);
}

// --- Tokenizer ----------------------------------------------------------------

type Token =
  | { type: 'number'; value: number }
  | { type: 'string'; value: string }
  | { type: 'identifier'; value: string; quoted: boolean }
  | { type: 'operator'; value: string }
  | { type: 'punctuation'; value: '(' | ')' | ',' };

const OPERATORS = ['<>', '!=', '<=', '>=', '=', '<', '>'];

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < input.length) {
    const char = input[index] ?? '';
    if (/\s/.test(char)) {
      index++;
      continue;
    }
    if (char === "'") {
      let value = '';
      index++;
      for (;;) {
        if (index >= input.length) throw new UnsupportedWhereError('Unterminated string literal');
        const next = input[index] ?? '';
        if (next === "'") {
          if (input[index + 1] === "'") {
            value += "'";
            index += 2;
            continue;
          }
          index++;
          break;
        }
        value += next;
        index++;
      }
      tokens.push({ type: 'string', value });
      continue;
    }
    if (char === '"') {
      const end = input.indexOf('"', index + 1);
      if (end < 0) throw new UnsupportedWhereError('Unterminated quoted identifier');
      tokens.push({ type: 'identifier', value: input.slice(index + 1, end), quoted: true });
      index = end + 1;
      continue;
    }
    const number = /^\d+(\.\d+)?([eE][+-]?\d+)?|^\.\d+/.exec(input.slice(index));
    if (number) {
      tokens.push({ type: 'number', value: Number(number[0]) });
      index += number[0].length;
      continue;
    }
    const identifier = /^[A-Za-z_][A-Za-z0-9_.]*/.exec(input.slice(index));
    if (identifier) {
      tokens.push({ type: 'identifier', value: identifier[0], quoted: false });
      index += identifier[0].length;
      continue;
    }
    const operator = OPERATORS.find((candidate) => input.startsWith(candidate, index));
    if (operator) {
      tokens.push({ type: 'operator', value: operator });
      index += operator.length;
      continue;
    }
    if (char === '(' || char === ')' || char === ',') {
      tokens.push({ type: 'punctuation', value: char });
      index++;
      continue;
    }
    if (char === '-') {
      tokens.push({ type: 'operator', value: '-' });
      index++;
      continue;
    }
    throw new UnsupportedWhereError(`Unexpected character "${char}"`);
  }
  return tokens;
}

// --- Syntax tree --------------------------------------------------------------

export type Operand =
  | { kind: 'field'; name: string }
  | { kind: 'literal'; value: string | number | null; date?: boolean }
  | { kind: 'call'; fn: 'upper' | 'lower'; arg: Operand };

export type ComparisonOperator = '=' | '<>' | '<' | '<=' | '>' | '>=';

export type WhereNode =
  | { kind: 'and' | 'or'; left: WhereNode; right: WhereNode }
  | { kind: 'not'; expr: WhereNode }
  | { kind: 'compare'; op: ComparisonOperator; left: Operand; right: Operand }
  | { kind: 'like'; negated: boolean; operand: Operand; pattern: Operand; escape?: string }
  | { kind: 'in'; negated: boolean; operand: Operand; values: Operand[] }
  | { kind: 'null'; negated: boolean; operand: Operand }
  | { kind: 'between'; negated: boolean; operand: Operand; low: Operand; high: Operand };

const RESERVED = new Set([
  'AND',
  'OR',
  'NOT',
  'LIKE',
  'IN',
  'IS',
  'NULL',
  'BETWEEN',
  'ESCAPE',
  'DATE',
  'TIMESTAMP',
]);

class Parser {
  private index = 0;
  private readonly tokens: Token[];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): WhereNode {
    const node = this.parseOr();
    if (this.index < this.tokens.length)
      throw new UnsupportedWhereError('Unexpected input after the expression');
    return node;
  }

  private peek(): Token | undefined {
    return this.tokens[this.index];
  }

  private next(): Token {
    const token = this.tokens[this.index++];
    if (!token) throw new UnsupportedWhereError('Unexpected end of the expression');
    return token;
  }

  private isKeyword(keyword: string, offset = 0): boolean {
    const token = this.tokens[this.index + offset];
    return token?.type === 'identifier' && !token.quoted && token.value.toUpperCase() === keyword;
  }

  private acceptKeyword(keyword: string): boolean {
    if (!this.isKeyword(keyword)) return false;
    this.index++;
    return true;
  }

  private expectKeyword(keyword: string): void {
    if (!this.acceptKeyword(keyword)) throw new UnsupportedWhereError(`Expected ${keyword}`);
  }

  private acceptPunctuation(value: '(' | ')' | ','): boolean {
    const token = this.peek();
    if (token?.type !== 'punctuation' || token.value !== value) return false;
    this.index++;
    return true;
  }

  private expectPunctuation(value: '(' | ')' | ','): void {
    if (!this.acceptPunctuation(value)) throw new UnsupportedWhereError(`Expected "${value}"`);
  }

  private parseOr(): WhereNode {
    let node = this.parseAnd();
    while (this.acceptKeyword('OR')) node = { kind: 'or', left: node, right: this.parseAnd() };
    return node;
  }

  private parseAnd(): WhereNode {
    let node = this.parseNot();
    while (this.acceptKeyword('AND')) node = { kind: 'and', left: node, right: this.parseNot() };
    return node;
  }

  private parseNot(): WhereNode {
    if (this.acceptKeyword('NOT')) return { kind: 'not', expr: this.parseNot() };
    return this.parsePredicate();
  }

  private parsePredicate(): WhereNode {
    if (this.acceptPunctuation('(')) {
      const node = this.parseOr();
      this.expectPunctuation(')');
      return node;
    }
    const operand = this.parseOperand();

    const token = this.peek();
    if (token?.type === 'operator' && token.value !== '-') {
      this.index++;
      const op = (token.value === '!=' ? '<>' : token.value) as ComparisonOperator;
      return { kind: 'compare', op, left: operand, right: this.parseOperand() };
    }
    if (this.acceptKeyword('IS')) {
      const negated = this.acceptKeyword('NOT');
      this.expectKeyword('NULL');
      return { kind: 'null', negated, operand };
    }
    const negated = this.acceptKeyword('NOT');
    if (this.acceptKeyword('LIKE')) {
      const pattern = this.parseOperand();
      let escape: string | undefined;
      if (this.acceptKeyword('ESCAPE')) {
        const escapeToken = this.next();
        if (escapeToken.type !== 'string' || escapeToken.value.length !== 1) {
          throw new UnsupportedWhereError('ESCAPE expects a single character');
        }
        escape = escapeToken.value;
      }
      return { kind: 'like', negated, operand, pattern, ...(escape !== undefined ? { escape } : {}) };
    }
    if (this.acceptKeyword('IN')) {
      this.expectPunctuation('(');
      const values = [this.parseOperand()];
      while (this.acceptPunctuation(',')) values.push(this.parseOperand());
      this.expectPunctuation(')');
      return { kind: 'in', negated, operand, values };
    }
    if (this.acceptKeyword('BETWEEN')) {
      const low = this.parseOperand();
      this.expectKeyword('AND');
      return { kind: 'between', negated, operand, low, high: this.parseOperand() };
    }
    throw new UnsupportedWhereError('Expected a comparison');
  }

  private parseOperand(): Operand {
    const token = this.next();
    if (token.type === 'number') return { kind: 'literal', value: token.value };
    if (token.type === 'string') return { kind: 'literal', value: token.value };
    if (token.type === 'operator' && token.value === '-') {
      const number = this.next();
      if (number.type !== 'number') throw new UnsupportedWhereError('Expected a number after "-"');
      return { kind: 'literal', value: -number.value };
    }
    if (token.type !== 'identifier') throw new UnsupportedWhereError('Expected a field or a value');
    if (token.quoted) return { kind: 'field', name: token.value };

    const upper = token.value.toUpperCase();
    if (upper === 'NULL') return { kind: 'literal', value: null };
    if (upper === 'DATE' || upper === 'TIMESTAMP') {
      const text = this.next();
      if (text.type !== 'string') throw new UnsupportedWhereError(`${upper} expects a string literal`);
      const time = parseSqlDate(text.value);
      if (time === null) throw new UnsupportedWhereError(`Invalid ${upper} literal "${text.value}"`);
      return { kind: 'literal', value: time, date: true };
    }
    if ((upper === 'UPPER' || upper === 'LOWER') && this.acceptPunctuation('(')) {
      const arg = this.parseOperand();
      this.expectPunctuation(')');
      return { kind: 'call', fn: upper === 'UPPER' ? 'upper' : 'lower', arg };
    }
    if (RESERVED.has(upper)) throw new UnsupportedWhereError(`Unexpected keyword ${upper}`);
    if (this.peek()?.type === 'punctuation' && this.peek()?.value === '(') {
      throw new UnsupportedWhereError(`Function ${token.value}() is not supported`);
    }
    return { kind: 'field', name: token.value };
  }
}

/** `YYYY-MM-DD[ HH:MI:SS]` (UTC) as epoch milliseconds. */
function parseSqlDate(text: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(text.trim());
  if (!match) return null;
  const [, year, month, day, hours = '0', minutes = '0', seconds = '0'] = match;
  const time = Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hours),
    Number(minutes),
    Number(seconds),
  );
  return Number.isNaN(time) ? null : time;
}

/** Parses a where clause. Throws `UnsupportedWhereError` for syntax outside the subset. */
export function parseWhere(where: string): WhereNode {
  const tokens = tokenize(where);
  if (tokens.length === 0) throw new UnsupportedWhereError('The where clause is empty');
  return new Parser(tokens).parse();
}

// --- Client-side evaluation ---------------------------------------------------

type Value = string | number | boolean | null;

function lookup(properties: Readonly<Record<string, unknown>>, name: string): Value {
  let value: unknown = properties[name];
  if (value === undefined) {
    const lower = name.toLowerCase();
    const key = Object.keys(properties).find((candidate) => candidate.toLowerCase() === lower);
    value = key === undefined ? undefined : properties[key];
  }
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  return String(value);
}

interface Evaluated {
  value: Value;
  date: boolean;
}

function evaluateOperand(operand: Operand, properties: Readonly<Record<string, unknown>>): Evaluated {
  switch (operand.kind) {
    case 'field':
      return { value: lookup(properties, operand.name), date: false };
    case 'literal':
      return { value: operand.value, date: operand.date === true };
    case 'call': {
      const { value } = evaluateOperand(operand.arg, properties);
      if (value === null) return { value: null, date: false };
      const text = String(value);
      return { value: operand.fn === 'upper' ? text.toUpperCase() : text.toLowerCase(), date: false };
    }
  }
}

function toTime(value: Value): number | null {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const time = Date.parse(value);
    return Number.isNaN(time) ? null : time;
  }
  return null;
}

/** Compares two non-null values with SQL-like coercion; `null` when they are not comparable. */
function compareValues(a: Evaluated, b: Evaluated): number | null {
  if (a.value === null || b.value === null) return null;
  if (a.date || b.date) {
    const left = toTime(a.value);
    const right = toTime(b.value);
    return left === null || right === null ? null : left - right;
  }
  if (typeof a.value === 'number' || typeof b.value === 'number') {
    const left = Number(a.value);
    const right = Number(b.value);
    if (Number.isNaN(left) || Number.isNaN(right)) return null;
    return left - right;
  }
  const left = String(a.value);
  const right = String(b.value);
  return left < right ? -1 : left > right ? 1 : 0;
}

function likeToRegExp(pattern: string, escape: string | undefined): RegExp {
  let source = '';
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index] ?? '';
    if (escape !== undefined && char === escape && index + 1 < pattern.length) {
      source += (pattern[++index] ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    } else if (char === '%') source += '[\\s\\S]*';
    else if (char === '_') source += '[\\s\\S]';
    else source += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${source}$`);
}

function evaluateNode(node: WhereNode, properties: Readonly<Record<string, unknown>>): boolean {
  switch (node.kind) {
    case 'and':
      return evaluateNode(node.left, properties) && evaluateNode(node.right, properties);
    case 'or':
      return evaluateNode(node.left, properties) || evaluateNode(node.right, properties);
    case 'not':
      return !evaluateNode(node.expr, properties);
    case 'compare': {
      const order = compareValues(
        evaluateOperand(node.left, properties),
        evaluateOperand(node.right, properties),
      );
      if (order === null) return false;
      switch (node.op) {
        case '=':
          return order === 0;
        case '<>':
          return order !== 0;
        case '<':
          return order < 0;
        case '<=':
          return order <= 0;
        case '>':
          return order > 0;
        case '>=':
          return order >= 0;
      }
      return false;
    }
    case 'like': {
      const { value } = evaluateOperand(node.operand, properties);
      const pattern = evaluateOperand(node.pattern, properties).value;
      if (value === null || pattern === null) return false;
      return likeToRegExp(String(pattern), node.escape).test(String(value)) !== node.negated;
    }
    case 'in': {
      const operand = evaluateOperand(node.operand, properties);
      if (operand.value === null) return false;
      const found = node.values.some(
        (candidate) => compareValues(operand, evaluateOperand(candidate, properties)) === 0,
      );
      return found !== node.negated;
    }
    case 'null':
      return (evaluateOperand(node.operand, properties).value === null) !== node.negated;
    case 'between': {
      const operand = evaluateOperand(node.operand, properties);
      const low = compareValues(operand, evaluateOperand(node.low, properties));
      const high = compareValues(operand, evaluateOperand(node.high, properties));
      if (low === null || high === null) return false;
      return (low >= 0 && high <= 0) !== node.negated;
    }
  }
}

/** Builds a predicate testing feature properties against a where clause. Field names are case-insensitive. */
export function compileWhere(
  where: string,
): (properties: Readonly<Record<string, unknown>> | null) => boolean {
  const node = parseWhere(where);
  return (properties) => evaluateNode(node, properties ?? {});
}

// --- MapLibre filter expressions ----------------------------------------------

type Expression = ExpressionSpecification;

function fieldOf(operand: Operand): string | null {
  if (operand.kind === 'field') return operand.name;
  if (operand.kind === 'call') return fieldOf(operand.arg);
  return null;
}

/** A string-typed expression for an operand (fields are read with `to-string`). */
function stringExpression(operand: Operand): Expression | string {
  switch (operand.kind) {
    case 'field':
      return ['to-string', ['get', operand.name]];
    case 'literal':
      if (typeof operand.value !== 'string') throw new UnsupportedWhereError('Expected a string value');
      return operand.value;
    case 'call': {
      const inner = stringExpression(operand.arg);
      if (typeof inner === 'string')
        return operand.fn === 'upper' ? inner.toUpperCase() : inner.toLowerCase();
      return operand.fn === 'upper' ? ['upcase', inner] : ['downcase', inner];
    }
  }
}

/** `[field-side, literal]` of a comparison, swapping the operator when the literal comes first. */
function normalizeComparison(
  node: Extract<WhereNode, { kind: 'compare' }>,
): { field: Operand; literal: Extract<Operand, { kind: 'literal' }>; op: ComparisonOperator } | null {
  const flipped: Record<ComparisonOperator, ComparisonOperator> = {
    '=': '=',
    '<>': '<>',
    '<': '>',
    '<=': '>=',
    '>': '<',
    '>=': '<=',
  };
  if (node.right.kind === 'literal' && node.left.kind !== 'literal')
    return { field: node.left, literal: node.right, op: node.op };
  if (node.left.kind === 'literal' && node.right.kind !== 'literal') {
    return { field: node.right, literal: node.left, op: flipped[node.op] };
  }
  return null;
}

/** Whether the property behind an operand exists (SQL comparisons with NULL are false). */
function hasValue(operand: Operand): Expression {
  const field = fieldOf(operand);
  if (field === null) throw new UnsupportedWhereError('Expected a field');
  return ['!=', ['get', field], null];
}

/**
 * A date comparison. Dates stored as numbers are epoch milliseconds; ISO 8601
 * text sorts by time once its missing time parts are filled in. MapLibre
 * cannot parse dates, so times in text are read as UTC.
 */
function compareDateExpression(field: string, mapOp: string, time: number): Expression {
  const text: Expression = ['to-string', ['get', field]];
  const clock: Expression = ['slice', text, 11, 19];
  const iso: Expression = [
    'concat',
    ['slice', text, 0, 10],
    'T',
    clock,
    ['slice', '00:00:00', ['length', clock]],
  ];
  return [
    'case',
    ['==', ['slice', text, 4, 5], '-'],
    [mapOp, iso, new Date(time).toISOString().slice(0, 19)],
    [mapOp, ['to-number', ['get', field]], time],
  ] as unknown as Expression;
}

function compareExpression(node: Extract<WhereNode, { kind: 'compare' }>): FilterSpecification {
  if (node.left.kind === 'literal' && node.right.kind === 'literal') {
    const order = compareValues(
      { value: node.left.value, date: false },
      { value: node.right.value, date: false },
    );
    const result =
      order !== null &&
      {
        '=': order === 0,
        '<>': order !== 0,
        '<': order < 0,
        '<=': order <= 0,
        '>': order > 0,
        '>=': order >= 0,
      }[node.op];
    return result;
  }
  const normalized = normalizeComparison(node);
  if (!normalized) throw new UnsupportedWhereError('Comparisons between two fields are not supported');
  const { field, literal, op } = normalized;
  if (literal.value === null) return false;
  const mapOp = op === '<>' ? '!=' : op === '=' ? '==' : op;

  if (typeof literal.value === 'number') {
    if (field.kind !== 'field') throw new UnsupportedWhereError('Numeric comparisons need a plain field');
    if (literal.date)
      return [
        'all',
        hasValue(field),
        compareDateExpression(field.name, mapOp, literal.value),
      ] as FilterSpecification;
    return [
      'all',
      hasValue(field),
      [mapOp, ['to-number', ['get', field.name]], literal.value],
    ] as FilterSpecification;
  }
  return ['all', hasValue(field), [mapOp, stringExpression(field), literal.value]] as FilterSpecification;
}

function likeExpression(node: Extract<WhereNode, { kind: 'like' }>): FilterSpecification {
  if (node.pattern.kind === 'field') throw new UnsupportedWhereError('LIKE patterns must be literals');
  const pattern = stringExpression(node.pattern);
  if (typeof pattern !== 'string') throw new UnsupportedWhereError('LIKE patterns must be literals');

  // Split into literal text and wildcards, honoring the escape character.
  let text = '';
  const wildcards: { index: number; char: '%' | '_' }[] = [];
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index] ?? '';
    if (node.escape !== undefined && char === node.escape && index + 1 < pattern.length)
      text += pattern[++index] ?? '';
    else if (char === '%' || char === '_') wildcards.push({ index: text.length, char });
    else text += char;
  }
  if (wildcards.some((wildcard) => wildcard.char === '_')) {
    throw new UnsupportedWhereError('The "_" wildcard is not supported for GeoJSON layers');
  }
  const leading = wildcards.some((wildcard) => wildcard.index === 0);
  const trailing = wildcards.some((wildcard) => wildcard.index === text.length);
  if (wildcards.some((wildcard) => wildcard.index !== 0 && wildcard.index !== text.length)) {
    throw new UnsupportedWhereError(
      'Only leading and trailing "%" wildcards are supported for GeoJSON layers',
    );
  }

  const value = stringExpression(node.operand);
  const length = text.length;
  let match: Expression | boolean;
  if (text === '') match = true;
  else if (leading && trailing) match = ['in', text, value];
  else if (trailing) match = ['==', ['slice', value, 0, length], text];
  else if (leading) {
    match = [
      'all',
      ['>=', ['length', value], length],
      ['==', ['slice', value, ['-', ['length', value], length]], text],
    ];
  } else match = ['==', value, text];

  const test: FilterSpecification = ['all', hasValue(node.operand), match] as FilterSpecification;
  return node.negated ? (['all', hasValue(node.operand), ['!', match]] as FilterSpecification) : test;
}

function nodeExpression(node: WhereNode): FilterSpecification {
  switch (node.kind) {
    case 'and':
      return ['all', nodeExpression(node.left), nodeExpression(node.right)] as FilterSpecification;
    case 'or':
      return ['any', nodeExpression(node.left), nodeExpression(node.right)] as FilterSpecification;
    case 'not':
      return ['!', nodeExpression(node.expr)] as FilterSpecification;
    case 'compare':
      return compareExpression(node);
    case 'like':
      return likeExpression(node);
    case 'null': {
      const field = fieldOf(node.operand);
      if (field === null) throw new UnsupportedWhereError('IS NULL needs a field');
      return [node.negated ? '!=' : '==', ['get', field], null] as FilterSpecification;
    }
    case 'in': {
      const tests = node.values.map((value): FilterSpecification =>
        compareExpression({ kind: 'compare', op: '=', left: node.operand, right: value }),
      );
      const any = ['any', ...tests] as FilterSpecification;
      return node.negated ? (['all', hasValue(node.operand), ['!', any]] as FilterSpecification) : any;
    }
    case 'between': {
      const range = [
        'all',
        compareExpression({ kind: 'compare', op: '>=', left: node.operand, right: node.low }),
        compareExpression({ kind: 'compare', op: '<=', left: node.operand, right: node.high }),
      ] as FilterSpecification;
      return node.negated ? (['all', hasValue(node.operand), ['!', range]] as FilterSpecification) : range;
    }
  }
}

/**
 * Converts a where clause into a MapLibre filter expression, for GeoJSON
 * layers. Field names are case-sensitive here. Date literals compare with
 * epoch milliseconds and with ISO 8601 text.
 */
export function whereToFilterExpression(where: string): FilterSpecification {
  return nodeExpression(parseWhere(where));
}
