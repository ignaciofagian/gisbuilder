/**
 * Writes the JSON Schema of the app configuration so editors can offer
 * validation and autocompletion through the `$schema` property.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { AppConfigSchema } from '../src/schema/app.ts';

const outFile = resolve(dirname(fileURLToPath(import.meta.url)), '../schema/app-config.schema.json');
const jsonSchema = z.toJSONSchema(AppConfigSchema, { io: 'input', unrepresentable: 'any' });

mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, `${JSON.stringify(jsonSchema, null, 2)}\n`);
console.log(`JSON Schema written to ${outFile}`);
