import { Input } from '@/components/ui/input';
import { Field, Section, TabHeader } from '~/components/form';
import { useIssueAt } from '~/app/issues';
import { useBuilder, useDocument } from '~/state/store';

const LOCALES = ['en', 'en-US', 'en-GB', 'es', 'es-ES', 'es-AR', 'pt-BR', 'fr', 'de', 'it'];

/** WAB's "Attribute" tab: what the app is called and how it presents itself. */
export function AttributesTab() {
  const { app } = useDocument();
  const update = useBuilder((state) => state.update);
  const setApp = (patch: Partial<typeof app>, key: string): void =>
    update((doc) => ({ ...doc, app: { ...doc.app, ...patch } }), key);
  const titleError = useIssueAt(['app', 'title']);

  return (
    <>
      <TabHeader
        title="App info"
        description="The name, subtitle and logo people see in your app’s header."
      />
      <Section title="Name">
        <Field label="Title" error={titleError}>
          {(id) => (
            <Input
              id={id}
              value={app.title}
              aria-invalid={titleError !== undefined}
              onChange={(event) => setApp({ title: event.target.value }, 'app.title')}
            />
          )}
        </Field>
        <Field label="Subtitle" hint="Optional. Shown under the title in themes that have room for it.">
          {(id) => (
            <Input
              id={id}
              value={app.subtitle ?? ''}
              onChange={(event) => setApp({ subtitle: event.target.value || undefined }, 'app.subtitle')}
            />
          )}
        </Field>
      </Section>
      <Section title="Logo">
        <Field label="Logo URL" hint="A link to a PNG or SVG image. Square images look best.">
          {(id) => (
            <Input
              id={id}
              placeholder="https://…/logo.svg"
              value={app.logo ?? ''}
              onChange={(event) => setApp({ logo: event.target.value || undefined }, 'app.logo')}
            />
          )}
        </Field>
        {app.logo && (
          <img src={app.logo} alt="Logo preview" className="size-16 rounded-md border object-contain p-1" />
        )}
      </Section>
      <Section
        title="Language and formats"
        description="How numbers and dates are written, e.g. 1,234.5 or 1.234,5."
      >
        <Field label="Locale">
          {(id) => (
            <>
              <Input
                id={id}
                list={`${id}-options`}
                value={app.locale ?? ''}
                placeholder="Each visitor's browser language"
                onChange={(event) => setApp({ locale: event.target.value || undefined }, 'app.locale')}
              />
              <datalist id={`${id}-options`}>
                {LOCALES.map((locale) => (
                  <option key={locale} value={locale} />
                ))}
              </datalist>
            </>
          )}
        </Field>
      </Section>
    </>
  );
}
