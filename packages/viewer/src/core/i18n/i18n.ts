import { canonicalLocale, type AppConfig, type I18nOverrides } from '@ignaciofagian/gisbuilder-config';
import { createInstance, type i18n as I18n } from 'i18next';
import type { WidgetRegistry } from '../widgets/registry';
import type { WidgetDefinition } from '../widgets/types';
import {
  browserLocales,
  configuredLocale,
  DEFAULT_LOCALE,
  languageOf,
  resolveLocale,
  type ResolvedLocale,
} from './locale';
import { toMessageTree, type MessageTree, type WidgetMessages } from './messages';

export type { I18n };

/** Namespace of the shell, layout themes, building blocks, popups and sign-in. */
export const CORE_NAMESPACE = 'core';

/** Namespace of a widget type's own translations. */
export function widgetNamespace(type: string): string {
  return `widget.${type}`;
}

const coreModules = import.meta.glob<unknown>('./nls/*.json', { eager: true, import: 'default' });

/** Core translations by locale, from `core/i18n/nls/<locale>.json`. */
export const CORE_MESSAGES: Readonly<Record<string, MessageTree>> = Object.fromEntries(
  Object.entries(coreModules).map(([path, module]) => {
    const locale = /([^/]+)\.json$/.exec(path)?.[1] ?? path;
    return [locale, toMessageTree(module, path)];
  }),
);

/** Locales the viewer ships translations for (`en` first). Default of `i18n.supportedLocales`. */
export const AVAILABLE_LOCALES: readonly string[] = [
  DEFAULT_LOCALE,
  ...Object.keys(CORE_MESSAGES)
    .filter((locale) => locale !== DEFAULT_LOCALE)
    .sort(),
];

interface ViewerI18nState {
  overrides: I18nOverrides;
  /** Pristine bundles by namespace and locale, to restore before re-applying overrides. */
  readonly bundles: Map<string, Map<string, MessageTree>>;
  /** Widget namespace loads by `locale|namespace`. */
  readonly loads: Map<string, Promise<void>>;
  readonly loaded: Set<string>;
}

const states = new WeakMap<I18n, ViewerI18nState>();

function stateOf(instance: I18n): ViewerI18nState {
  let state = states.get(instance);
  if (!state) {
    state = { overrides: {}, bundles: new Map(), loads: new Map(), loaded: new Set() };
    states.set(instance, state);
  }
  return state;
}

/**
 * Creates an isolated i18next instance with the core translations. Widget
 * namespaces are added later, on demand ({@link loadWidgetMessages}).
 */
export function createViewerI18n(locale: string = DEFAULT_LOCALE): I18n {
  const instance = createInstance();
  void instance.init({
    lng: locale,
    fallbackLng: DEFAULT_LOCALE,
    ns: [CORE_NAMESPACE],
    defaultNS: CORE_NAMESPACE,
    fallbackNS: false,
    resources: {},
    initAsync: false,
    returnNull: false,
    // React already escapes rendered text.
    interpolation: { escapeValue: false },
  });
  const state = stateOf(instance);
  const core = new Map<string, MessageTree>();
  for (const [lng, tree] of Object.entries(CORE_MESSAGES)) {
    core.set(lng, tree);
    instance.addResourceBundle(lng, CORE_NAMESPACE, tree, true, true);
  }
  state.bundles.set(CORE_NAMESPACE, core);
  return instance;
}

/** Locale of a resource bundle as i18next stores it (`es-uy` -> `es-UY`). */
function bundleLocale(locale: string): string {
  return canonicalLocale(locale) ?? locale;
}

/** Restores the pristine translations of a namespace and applies the overrides on top. */
function refreshNamespace(instance: I18n, namespace: string): void {
  const state = stateOf(instance);
  for (const lng of Object.keys(instance.store.data)) {
    if (instance.hasResourceBundle(lng, namespace)) instance.removeResourceBundle(lng, namespace);
  }
  for (const [lng, tree] of state.bundles.get(namespace) ?? []) {
    instance.addResourceBundle(lng, namespace, tree, true, true);
  }
  for (const [lng, namespaces] of Object.entries(state.overrides)) {
    for (const [key, value] of Object.entries(namespaces[namespace] ?? {})) {
      instance.addResource(bundleLocale(lng), namespace, key, value, { silent: true });
    }
  }
}

/**
 * Sets the app's text overrides (`i18n.overrides`), replacing the previous
 * ones, and applies them to the namespaces already loaded.
 */
export function setI18nOverrides(instance: I18n, overrides: I18nOverrides | undefined): void {
  const state = stateOf(instance);
  const namespaces = new Set([
    ...state.bundles.keys(),
    ...Object.values(state.overrides).flatMap(Object.keys),
  ]);
  state.overrides = overrides ?? {};
  for (const namespace of Object.values(state.overrides).flatMap(Object.keys)) namespaces.add(namespace);
  for (const namespace of namespaces) refreshNamespace(instance, namespace);
}

/** Locales to load for `locale`, most specific first, among the available ones: `es-UY` -> `es-UY`, `es`, `en`. */
export function localeChain(locale: string, available: readonly string[]): string[] {
  const byLowerCase = new Map(available.map((tag) => [tag.toLowerCase(), tag]));
  const chain = [locale, languageOf(locale), DEFAULT_LOCALE].flatMap(
    (tag) => byLowerCase.get(tag.toLowerCase()) ?? [],
  );
  return [...new Set(chain)];
}

async function fetchWidgetMessages(
  instance: I18n,
  type: string,
  messages: WidgetMessages,
  locale: string,
): Promise<void> {
  const state = stateOf(instance);
  const namespace = widgetNamespace(type);
  const bundles = state.bundles.get(namespace) ?? new Map<string, MessageTree>();
  state.bundles.set(namespace, bundles);
  await Promise.all(
    localeChain(locale, Object.keys(messages)).map(async (tag) => {
      const lng = bundleLocale(tag);
      const loader = messages[tag];
      if (bundles.has(lng) || !loader) return;
      try {
        bundles.set(lng, toMessageTree(await loader(), `${namespace} (${tag})`));
      } catch (error) {
        console.error(`Could not load the "${tag}" translations of widget "${type}"`, error);
      }
    }),
  );
  refreshNamespace(instance, namespace);
}

/**
 * Loads a widget's translations for the current locale (plus its fallbacks).
 * Returns `null` when they are already loaded, so callers can render without
 * suspending; otherwise a promise (stable per locale and widget type, never
 * rejected) to suspend on.
 */
export function loadWidgetMessages(
  instance: I18n,
  type: string,
  messages: WidgetMessages,
): Promise<void> | null {
  const state = stateOf(instance);
  const locale = instance.language || DEFAULT_LOCALE;
  const key = `${locale}|${widgetNamespace(type)}`;
  if (state.loaded.has(key)) return null;
  let load = state.loads.get(key);
  if (!load) {
    load = fetchWidgetMessages(instance, type, messages, locale).finally(() => state.loaded.add(key));
    state.loads.set(key, load);
  }
  return load;
}

/**
 * A widget's translated `title` or `description` (keys of its own namespace),
 * falling back to the text of its definition.
 */
export function widgetText(
  instance: I18n,
  definition: Pick<WidgetDefinition, 'type' | 'title' | 'description'>,
  field: 'title' | 'description',
): string | undefined {
  const ns = widgetNamespace(definition.type);
  return instance.exists(field, { ns }) ? instance.t(field, { ns }) : definition[field];
}

/** The UI locale before the app config is known: URL parameter, browser languages, then `en`. */
export function initialLocale(search: string = window.location.search): string {
  return resolveLocale({ search, browserLocales: browserLocales(), supportedLocales: AVAILABLE_LOCALES })
    .locale;
}

export interface ConfigureI18nOptions {
  /** Defaults to `window.location.search`. */
  search?: string;
  /** Defaults to `navigator.languages`. */
  browserLocales?: readonly string[];
}

/**
 * Applies an app config to an i18n instance: resolves the locale, applies the
 * text overrides and loads the translations of every enabled widget, so their
 * titles are translated before the UI renders. Never rejects.
 */
export async function configureViewerI18n(
  instance: I18n,
  config: AppConfig,
  registry: WidgetRegistry,
  options: ConfigureI18nOptions = {},
): Promise<ResolvedLocale> {
  const resolved = resolveLocale({
    search: options.search ?? window.location.search,
    configLocale: configuredLocale(config),
    browserLocales: options.browserLocales ?? browserLocales(),
    supportedLocales: config.i18n?.supportedLocales ?? AVAILABLE_LOCALES,
  });
  setI18nOverrides(instance, config.i18n?.overrides);
  if (instance.language !== resolved.locale) await instance.changeLanguage(resolved.locale);

  const types = new Set(config.widgets.filter((widget) => widget.enabled).map((widget) => widget.type));
  await Promise.all(
    [...types].map((type) => {
      const messages = registry.get(type)?.messages;
      return messages ? loadWidgetMessages(instance, type, messages) : null;
    }),
  );
  return resolved;
}
