import { WhereParameterSchema, type WhereParameter } from '@ignaciofagian/gisbuilder-config';
import { describe, expect, it } from 'vitest';
import { compileWhere } from './sql-where';
import { defaultParameterInputs, escapeLike, renderWhereTemplate } from './where-template';

const parameter = (input: Record<string, unknown>): WhereParameter => WhereParameterSchema.parse(input);

const name = parameter({
  type: 'string',
  name: 'name',
  label: 'Name',
  field: 'STATE_NAME',
  operators: ['contains', 'is', 'starts-with'],
});
const exact = parameter({
  type: 'string',
  name: 'abbr',
  label: 'Abbreviation',
  field: 'STATE_ABBR',
  caseSensitive: true,
  operators: ['is'],
});
const population = parameter({
  type: 'number',
  name: 'pop',
  label: 'Population',
  field: 'POP2007',
  operators: ['gt', 'between'],
});
const founded = parameter({
  type: 'date',
  name: 'founded',
  label: 'Founded',
  field: 'FOUNDED',
  operators: ['on', 'before', 'between'],
});
const region = parameter({
  type: 'list',
  name: 'region',
  label: 'Region',
  field: 'REGION',
  source: 'unique',
  multiple: true,
});
const optional = parameter({
  type: 'number',
  name: 'age',
  label: 'Age',
  field: 'MED_AGE',
  required: false,
  operators: ['lt'],
});

describe('renderWhereTemplate', () => {
  it('replaces placeholders with parenthesized predicates', () => {
    const result = renderWhereTemplate('{name} AND {pop}', [name, population], {
      name: { operator: 'contains', value: 'new' },
      pop: { operator: 'gt', value: 1000000 },
    });
    expect(result).toEqual({
      ok: true,
      where: "(UPPER(STATE_NAME) LIKE '%NEW%' ESCAPE '\\') AND (POP2007 > 1000000)",
    });
  });

  it('escapes quotes and LIKE wildcards in user values (no SQL injection)', () => {
    const injected = renderWhereTemplate('{abbr}', [exact], {
      abbr: { operator: 'is', value: "x' OR '1'='1" },
    });
    expect(injected).toEqual({ ok: true, where: "(STATE_ABBR = 'x'' OR ''1''=''1')" });

    const wildcards = renderWhereTemplate('{name}', [name], {
      name: { operator: 'starts-with', value: "50%_o'k" },
    });
    expect(wildcards).toEqual({ ok: true, where: "(UPPER(STATE_NAME) LIKE '50\\%\\_O''K%' ESCAPE '\\')" });
    if (!wildcards.ok) return;
    // The rendered clause only matches the literal text.
    const test = compileWhere(wildcards.where);
    expect(test({ STATE_NAME: "50%_o'k and more" })).toBe(true);
    expect(test({ STATE_NAME: "50xxo'k" })).toBe(false);
  });

  it('only accepts finite numbers and ISO dates', () => {
    expect(
      renderWhereTemplate('{pop}', [population], { pop: { operator: 'gt', value: '1 OR 1=1' } }),
    ).toEqual({
      ok: false,
      missing: [],
      invalid: ['pop'],
    });
    expect(
      renderWhereTemplate('{founded}', [founded], { founded: { operator: 'on', value: "2020-01-01' --" } }),
    ).toEqual({
      ok: false,
      missing: [],
      invalid: ['founded'],
    });
  });

  it('rejects operators the parameter does not offer', () => {
    const result = renderWhereTemplate('{pop}', [population], { pop: { operator: 'lt', value: 3 } });
    expect(result.ok).toBe(false);
  });

  it('builds ranges for between and date operators', () => {
    expect(
      renderWhereTemplate('{pop}', [population], { pop: { operator: 'between', value: 500, valueTo: 100 } }),
    ).toEqual({
      ok: true,
      where: '(POP2007 BETWEEN 100 AND 500)',
    });
    expect(
      renderWhereTemplate('{founded}', [founded], { founded: { operator: 'on', value: '2020-02-28' } }),
    ).toEqual({
      ok: true,
      where: "(FOUNDED >= DATE '2020-02-28' AND FOUNDED < DATE '2020-02-29')",
    });
    expect(
      renderWhereTemplate('{founded}', [founded], {
        founded: { operator: 'between', value: '2020-12-31', valueTo: '2020-01-01' },
      }),
    ).toEqual({ ok: true, where: "(FOUNDED >= DATE '2020-01-01' AND FOUNDED < DATE '2021-01-01')" });
  });

  it('uses IN for several list values and quotes only strings', () => {
    expect(
      renderWhereTemplate('{region}', [region], {
        region: { operator: 'is', value: ['West', "Mid'west", 3] },
      }),
    ).toEqual({
      ok: true,
      where: "(REGION IN ('West', 'Mid''west', 3))",
    });
    expect(
      renderWhereTemplate('{region}', [region], { region: { operator: 'is', value: ['West'] } }),
    ).toEqual({
      ok: true,
      where: "(REGION = 'West')",
    });
  });

  it('reports missing required values and disables empty optional ones', () => {
    expect(
      renderWhereTemplate('{name} AND {age}', [name, optional], { name: { operator: 'is', value: '  ' } }),
    ).toEqual({
      ok: false,
      missing: ['name'],
      invalid: [],
    });
    expect(renderWhereTemplate("STATE_ABBR <> 'DC' AND {age}", [optional], {})).toEqual({
      ok: true,
      where: "STATE_ABBR <> 'DC' AND (1=1)",
    });
  });

  it('keeps other braces untouched', () => {
    expect(renderWhereTemplate("NOTE = '{ not a placeholder }'", [], {})).toEqual({
      ok: true,
      where: "NOTE = '{ not a placeholder }'",
    });
  });
});

describe('helpers', () => {
  it('escapes LIKE wildcards and the escape character', () => {
    expect(escapeLike('100%_\\')).toBe('100\\%\\_\\\\');
  });

  it('derives initial inputs from parameter defaults', () => {
    const withDefault = parameter({
      type: 'number',
      name: 'n',
      label: 'N',
      field: 'F',
      operators: ['between'],
      defaultValue: 1,
      defaultValueTo: 5,
    });
    expect(defaultParameterInputs([withDefault, name])).toEqual({
      n: { operator: 'between', value: 1, valueTo: 5 },
      name: { operator: 'contains' },
    });
  });
});
