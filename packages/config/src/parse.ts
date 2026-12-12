import type { z } from 'zod';
import { AppConfigSchema, type AppConfig } from './schema/app.ts';

export type ParseResult<T> = { success: true; data: T } | { success: false; issues: string[] };

/** Formats zod issues as `path: message` strings suitable for logs and UIs. */
export function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '(root)';
    return `${path}: ${issue.message}`;
  });
}

/** Validates any value against a schema, applying defaults. */
export function parseWithSchema<S extends z.ZodType>(schema: S, input: unknown): ParseResult<z.infer<S>> {
  const result = schema.safeParse(input);
  return result.success
    ? { success: true, data: result.data }
    : { success: false, issues: formatIssues(result.error) };
}

/** Validates unknown input against the app config schema, applying defaults. */
export function parseAppConfig(input: unknown): ParseResult<AppConfig> {
  return parseWithSchema(AppConfigSchema, input);
}
