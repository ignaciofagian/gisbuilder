/** Translations of one namespace in one locale: nested objects of strings, as in `nls/en.json`. */
export interface MessageTree {
  readonly [key: string]: string | MessageTree;
}

/** Lazily imports the translations of one locale, e.g. `() => import('./nls/es.json')`. */
export type MessagesLoader = () => Promise<unknown>;

/**
 * Translations of a widget, by locale (the role of WAB's widget `nls/` folder).
 * `en` is required: it is the fallback for every other locale and for missing keys.
 */
export type WidgetMessages = { readonly en: MessagesLoader } & { readonly [locale: string]: MessagesLoader };

export function isMessageTree(value: unknown): value is MessageTree {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return Object.values(value).every((entry) => typeof entry === 'string' || isMessageTree(entry));
}

/** Accepts both a JSON module (`{ default: {...} }`) and the JSON object itself. */
export function toMessageTree(loaded: unknown, origin: string): MessageTree {
  const value =
    typeof loaded === 'object' && loaded !== null && 'default' in loaded && isMessageTree(loaded.default)
      ? loaded.default
      : loaded;
  if (!isMessageTree(value))
    throw new Error(`${origin} is not a translation file (nested objects of strings)`);
  return value;
}

const NLS_FILE = /(?:^|\/)([A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*)\.json$/;

/**
 * Builds a widget's `messages` from `import.meta.glob('./nls/*.json')`, so a
 * new language is added by dropping `nls/<locale>.json` in the widget folder:
 *
 * ```ts
 * messages: widgetMessages(import.meta.glob('./nls/*.json')),
 * ```
 */
export function widgetMessages(modules: Readonly<Record<string, MessagesLoader>>): WidgetMessages {
  const loaders: Record<string, MessagesLoader> = {};
  for (const [path, loader] of Object.entries(modules)) {
    const locale = NLS_FILE.exec(path)?.[1];
    if (!locale) throw new Error(`Unexpected translation file name "${path}": use nls/<locale>.json`);
    loaders[locale] = loader;
  }
  const { en } = loaders;
  if (!en) throw new Error('Widget translations need an nls/en.json file');
  return { ...loaders, en };
}

/** Flattens a message tree to dotted keys: `{ a: { b: 'x' } }` -> `{ 'a.b': 'x' }`. */
export function flattenMessages(tree: MessageTree, prefix = ''): Record<string, string> {
  const flat: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') flat[path] = value;
    else Object.assign(flat, flattenMessages(value, path));
  }
  return flat;
}
