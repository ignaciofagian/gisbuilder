/**
 * Consistency of every translation file: core (`core/i18n/nls`) and widgets
 * (`widgets/<type>/nls`). Every locale must have exactly the keys of `en.json`
 * (plural keys compared by base key, with the plural forms of each locale),
 * and every literal `t('key')` in the sources must exist in English.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { flattenMessages, isMessageTree } from './messages';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CORE_NLS = join(SRC, 'core', 'i18n', 'nls');
const WIDGETS = join(SRC, 'widgets');
const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

interface Bundle {
  name: string;
  dir: string;
  /** Source folders whose `t('...')` calls should resolve in this bundle (or in core). */
  sources: string[];
}

const widgetBundles: Bundle[] = readdirSync(WIDGETS)
  .filter((name) => statSync(join(WIDGETS, name)).isDirectory())
  .map((name) => ({
    name: `widget.${name}`,
    dir: join(WIDGETS, name, 'nls'),
    sources: [join(WIDGETS, name)],
  }));

const coreBundle: Bundle = {
  name: 'core',
  dir: CORE_NLS,
  sources: ['app', 'components', 'core', 'themes', 'embed'].map((folder) => join(SRC, folder)),
};

function readLocale(dir: string, file: string): Record<string, string> {
  const parsed: unknown = JSON.parse(readFileSync(join(dir, file), 'utf8'));
  if (!isMessageTree(parsed)) throw new Error(`${file} must contain nested objects of strings`);
  return flattenMessages(parsed);
}

function locales(dir: string): string[] {
  return readdirSync(dir)
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.slice(0, -'.json'.length));
}

/** Base keys, with the plural forms found for each plural key. */
function analyze(keys: readonly string[]): { base: Set<string>; plurals: Map<string, Set<string>> } {
  const base = new Set<string>();
  const plurals = new Map<string, Set<string>>();
  for (const key of keys) {
    const match = PLURAL_SUFFIX.exec(key);
    if (!match?.[1]) {
      base.add(key);
      continue;
    }
    const root = key.slice(0, match.index);
    base.add(root);
    plurals.set(root, (plurals.get(root) ?? new Set()).add(match[1]));
  }
  return { base, plurals };
}

function sourceFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'nls' ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const T_CALL = /\bt\(\s*(['"])([A-Za-z0-9_.-]+)\1/g;

describe.each([coreBundle, ...widgetBundles])('translations of $name', ({ name, dir, sources }) => {
  it('has nls/en.json and nls/es.json', () => {
    expect(locales(dir)).toEqual(expect.arrayContaining(['en', 'es']));
  });

  const englishKeys = Object.keys(existsSync(join(dir, 'en.json')) ? readLocale(dir, 'en.json') : {});
  const english = analyze(englishKeys);

  it.each(existsSync(dir) ? locales(dir) : [])(
    '%s.json has the keys of en.json and valid plural forms',
    (locale) => {
      const { base, plurals } = analyze(Object.keys(readLocale(dir, `${locale}.json`)));
      expect([...base].sort()).toEqual([...english.base].sort());
      expect([...plurals.keys()].sort()).toEqual([...english.plurals.keys()].sort());
      const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
      for (const [key, forms] of plurals) {
        // `zero` is optional in i18next; every other CLDR category of the locale is required.
        const required = categories.filter((category) => category !== 'zero');
        expect({ key, forms: [...forms].filter((form) => form !== 'zero').sort() }).toEqual({
          key,
          forms: [...required].sort(),
        });
      }
    },
  );

  it('defines every key used with a literal t() call', () => {
    const core = analyze(Object.keys(readLocale(CORE_NLS, 'en.json'))).base;
    const missing = sources.flatMap(sourceFiles).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .filter((line) => !/^\s*(\*|\/\/)/.test(line)) // Skip comments (doc examples).
        .flatMap((line) => [...line.matchAll(T_CALL)].map((match) => match[2] ?? ''))
        .filter((key) => !english.base.has(key) && !core.has(key))
        .map((key) => `${relative(SRC, file)}: ${key}`),
    );
    expect(missing, `missing keys in ${name}`).toEqual([]);
  });
});
