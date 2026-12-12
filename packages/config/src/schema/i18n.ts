import { z } from 'zod';

/** Returns the canonical form of a BCP 47 language tag (e.g. `es-uy` -> `es-UY`), or `undefined` when invalid. */
export function canonicalLocale(tag: string): string | undefined {
  try {
    return Intl.getCanonicalLocales(tag)[0];
  } catch {
    return undefined;
  }
}

/** A BCP 47 language tag such as `en`, `es` or `pt-BR`. */
export const LocaleTagSchema = z
  .string()
  .min(2)
  .refine((tag) => canonicalLocale(tag) !== undefined, { message: 'Invalid BCP 47 language tag' });

/**
 * UI text overrides: locale -> namespace -> key -> text. Namespaces are `core`
 * (shell, layout themes, popups, sign-in) and `widget.<type>` (one per widget
 * type). Nested keys use dots, e.g. `{ "es": { "widget.home": { "title": "Inicio" } } }`.
 */
export const I18nOverridesSchema = z.record(
  LocaleTagSchema,
  z.record(z.string().min(1), z.record(z.string().min(1), z.string())),
);

/**
 * Internationalization of the viewer UI. The UI locale is resolved in this
 * order: the `?locale=` URL parameter, `defaultLocale` (or the legacy
 * `app.locale`), the browser languages and finally `en`. A candidate is only
 * used when it matches `supportedLocales` (by exact tag or language). The
 * resolved locale also drives number and date formatting.
 */
export const I18nSchema = z
  .object({
    /** Locale used when the URL does not ask for one. Takes precedence over `app.locale`. */
    defaultLocale: LocaleTagSchema.optional(),
    /**
     * Locales users may get. Defaults to the locales the viewer ships
     * translations for. A regional tag (`es-UY`) also accepts its language (`es`) and vice versa.
     */
    supportedLocales: z.array(LocaleTagSchema).min(1).optional(),
    /** Replaces any UI string without code changes. */
    overrides: I18nOverridesSchema.optional(),
  })
  .superRefine((i18n, ctx) => {
    if (!i18n.defaultLocale || !i18n.supportedLocales) return;
    const language = (tag: string): string => tag.split('-')[0]?.toLowerCase() ?? tag;
    const wanted = language(i18n.defaultLocale);
    if (!i18n.supportedLocales.some((tag) => language(tag) === wanted)) {
      ctx.addIssue({
        code: 'custom',
        path: ['defaultLocale'],
        message: `Default locale "${i18n.defaultLocale}" is not in supportedLocales`,
      });
    }
  });

export type I18nConfig = z.infer<typeof I18nSchema>;
export type I18nOverrides = z.infer<typeof I18nOverridesSchema>;
