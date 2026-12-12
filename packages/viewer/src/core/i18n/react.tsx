import type { i18n as I18n, TFunction } from 'i18next';
import { createContext, use, useContext, type ReactNode } from 'react';
import { getI18n, I18nContext, I18nextProvider, setI18n, useTranslation } from 'react-i18next';
import { CORE_NAMESPACE, createViewerI18n, loadWidgetMessages, widgetNamespace } from './i18n';
import type { WidgetMessages } from './messages';

/**
 * Instance used by components rendered outside a viewer (tests, the builder's
 * own components...): English core translations, no widget namespaces.
 */
const fallbackI18n = createViewerI18n();
setI18n(fallbackI18n);

/** Provides a viewer's i18n instance to the React tree. */
export const ViewerI18nProvider = I18nextProvider;

/** Translation function bound to one namespace. */
export type Translate = TFunction<string>;

/** Translations of the `core` namespace (shell, themes, building blocks, popups, sign-in). */
export function useCoreTranslation(): { t: Translate; locale: string } {
  const { t, i18n } = useTranslation(CORE_NAMESPACE);
  return { t, locale: i18n.language };
}

/**
 * The viewer's i18n instance itself (`useTranslation().i18n` is a proxy whose
 * identity changes). Re-renders when the language changes.
 */
export function useI18nInstance(): I18n {
  useTranslation();
  return useContext(I18nContext)?.i18n ?? getI18n();
}

/** The resolved UI locale (BCP 47). Use it for `Intl` number and date formatting. */
export function useLocale(): string {
  return useTranslation().i18n.language;
}

const WidgetNamespaceContext = createContext<string | null>(null);

export interface WidgetTranslationScopeProps {
  type: string;
  messages: WidgetMessages | undefined;
  children: ReactNode;
}

/**
 * Loads a widget's translations for the current locale (suspending until they
 * are available) and binds {@link useWidgetTranslation} to its namespace.
 * Rendered by `WidgetHost` inside its Suspense boundary.
 */
export function WidgetTranslationScope({ type, messages, children }: WidgetTranslationScopeProps) {
  const i18n = useI18nInstance();
  if (messages) {
    const pending = loadWidgetMessages(i18n, type, messages);
    if (pending) use(pending);
  }
  return <WidgetNamespaceContext value={widgetNamespace(type)}>{children}</WidgetNamespaceContext>;
}

/**
 * Translations of the current widget (its own `nls/` files), for the widget
 * component and every component it renders.
 *
 * ```tsx
 * const { t, locale } = useWidgetTranslation();
 * t('featureCount', { count: 3 }); // "3 features" / "3 entidades"
 * ```
 */
export function useWidgetTranslation(): { t: Translate; locale: string } {
  const namespace = useContext(WidgetNamespaceContext);
  if (!namespace) throw new Error('useWidgetTranslation must be used inside a widget rendered by WidgetHost');
  const { t, i18n } = useTranslation(namespace);
  return { t, locale: i18n.language };
}
