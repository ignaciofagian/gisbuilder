import { describe, expect, it } from 'vitest';
import { FilterWidgetConfigSchema } from './filter.ts';
import { QueryWidgetConfigSchema } from './query.ts';
import { wherePlaceholders } from './where-template.ts';

describe('where templates', () => {
  it('lists placeholders once, ignoring other braces', () => {
    expect(wherePlaceholders("{a} AND {b_2} OR {a} AND X = '{ not one }'")).toEqual(['a', 'b_2']);
  });

  it('applies defaults to queries and parameters', () => {
    const config = QueryWidgetConfigSchema.parse({
      queries: [
        {
          id: 'by-name',
          title: 'States by name',
          layerId: 'states',
          where: '{name}',
          parameters: [{ type: 'string', name: 'name', label: 'Name', field: 'STATE_NAME' }],
        },
      ],
    });
    const [query] = config.queries;
    expect(query?.spatialFilters).toEqual([]);
    expect(query?.parameters[0]).toMatchObject({ operators: ['is'], required: true, caseSensitive: false });
  });

  it('rejects placeholders without a parameter and duplicate parameter names', () => {
    const result = FilterWidgetConfigSchema.safeParse({
      filters: [
        {
          id: 'f',
          title: 'F',
          layerId: 'states',
          where: '{missing} AND {pop}',
          parameters: [
            { type: 'number', name: 'pop', label: 'A', field: 'POP' },
            { type: 'number', name: 'pop', label: 'B', field: 'POP' },
          ],
        },
      ],
    });
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((issue) => issue.message) ?? [];
    expect(messages).toContain('"{missing}" does not match any parameter');
    expect(messages).toContain('Duplicate parameter "pop"');
  });

  it('rejects unsafe field names and static lists without options', () => {
    const parse = (parameter: Record<string, unknown>) =>
      FilterWidgetConfigSchema.safeParse({
        filters: [
          {
            id: 'f',
            title: 'F',
            layerId: 'l',
            where: '{p}',
            parameters: [{ name: 'p', label: 'P', ...parameter }],
          },
        ],
      }).success;
    expect(parse({ type: 'string', field: 'NAME) OR (1=1' })).toBe(false);
    expect(parse({ type: 'list', field: 'NAME', source: 'static' })).toBe(false);
    expect(parse({ type: 'list', field: 'NAME', source: 'static', options: [{ value: 'a' }] })).toBe(true);
  });
});
