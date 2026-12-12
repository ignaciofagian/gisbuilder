export { activeViewerI18n, setActiveViewerI18n } from './active';
export {
  AVAILABLE_LOCALES,
  CORE_NAMESPACE,
  configureViewerI18n,
  createViewerI18n,
  initialLocale,
  loadWidgetMessages,
  setI18nOverrides,
  widgetNamespace,
  widgetText,
  type ConfigureI18nOptions,
  type I18n,
} from './i18n';
export {
  applyDocumentLocale,
  configuredLocale,
  DEFAULT_LOCALE,
  matchLocale,
  resolveLocale,
  textDirection,
  type ResolvedLocale,
} from './locale';
export { widgetMessages, type MessagesLoader, type MessageTree, type WidgetMessages } from './messages';
export {
  useCoreTranslation,
  useI18nInstance,
  useLocale,
  useWidgetTranslation,
  ViewerI18nProvider,
  WidgetTranslationScope,
  type Translate,
} from './react';
