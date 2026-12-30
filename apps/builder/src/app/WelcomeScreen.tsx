import { FileJsonIcon, GlobeIcon, HistoryIcon, LinkIcon, SparklesIcon, UploadIcon } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/lib/async';
import { cn } from '@/lib/utils';
import { useCapabilities } from '~/capabilities';
import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import { ImportAppDialog } from '~/migration/ImportAppDialog';
import type { MigrationReport } from '~/state/app-import';
import { createApp, savesSettled } from '~/state/library';
import { AppLibrary } from './library/AppLibrary';
import { BuilderColorModeMenu } from './color-mode';
import { VersionFooter } from './VersionFooter';
import { clearDraft, loadDraft, readAppFile, useDraft } from '~/state/persistence';
import { goToSection } from '~/router';
import { useBuilder } from '~/state/store';
import { createBlankApp } from '~/state/templates';

/** A start option: icon, title and description, with its action at the bottom. */
function ChoiceCard({
  icon,
  title,
  description,
  children,
  className,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn('flex h-full flex-col gap-4 rounded-xl border bg-background p-5 shadow-xs', className)}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-5">
        {icon}
      </span>
      <div className="space-y-1">
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="mt-auto space-y-2">{children}</div>
    </section>
  );
}

/** The browser keeps a single draft: asks before replacing one with work saved nowhere else. */
async function confirmReplacingDraft(): Promise<boolean> {
  await savesSettled();
  const draft = loadDraft();
  // Drafts of the server library only matter while the server does not have their last changes.
  if (!draft || (draft.libraryApp && !draft.unsaved)) return true;
  const title = draft.document.app?.title || 'Untitled app';
  return window.confirm(
    `Replace “${title}”? The browser keeps one app at a time, and changes you have not saved elsewhere will be lost. To keep it, cancel and choose Continue.`,
  );
}

/**
 * First screen: continue the draft, start a new app, open an existing
 * `app.json` or, with the import service, import a Web AppBuilder app.
 */
export function WelcomeScreen() {
  const openDocument = useBuilder((state) => state.open);
  const { webMapImport, appLibrary } = useCapabilities();
  const resumeDraft = useBuilder((state) => state.resume);
  const saving = useBuilder((state) => state.saveState === 'saving');
  const storedDraft = useDraft();
  // With the server library, the list of apps replaces the browser draft, unless only the draft has the last changes.
  const draft = storedDraft && (!appLibrary || (storedDraft.unsaved && !saving)) ? storedDraft : null;

  /**
   * Opens a new or imported app. With the server library it is saved there
   * first, so it shows up in the list and is saved as you go.
   */
  const open = async (
    document: AppConfigInput,
    fileName?: string,
    report?: MigrationReport,
  ): Promise<void> => {
    if (!(await confirmReplacingDraft())) return;
    try {
      const saved = appLibrary ? await createApp(document) : undefined;
      openDocument(document, fileName, report, saved);
      goToSection('theme');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  const [title, setTitle] = useState('');
  const [importing, setImporting] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const openFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    try {
      await open(await readAppFile(file), file.name);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <main className="relative flex h-full overflow-auto bg-[var(--builder-canvas)] px-6 pt-14 pb-6">
      <div className="absolute top-3 right-3">
        <BuilderColorModeMenu />
      </div>
      {/* Auto margins center the content but, unlike align-items, never cut it off when it overflows. */}
      <div className={cn('m-auto w-full space-y-8', webMapImport ? 'max-w-5xl' : 'max-w-3xl')}>
        <div className="text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-primary text-xl font-bold text-primary-foreground">
            M
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Build a web map app</h1>
          <p className="mx-auto mt-2 max-w-xl text-muted-foreground">
            Pick a theme, add your layers and widgets, and see the result live as you go. No code needed.
          </p>
        </div>

        {draft && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4 shadow-xs">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <HistoryIcon className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                Continue “{draft.document.app?.title || 'Untitled app'}”
              </p>
              <p className="text-xs text-muted-foreground">
                Last edited {new Date(draft.savedAt).toLocaleString()}
                {draft.unsaved && ' · Your last changes are only in this browser'}
              </p>
            </div>
            <div className="ml-auto flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  clearDraft();
                  window.location.reload();
                }}
              >
                Discard
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  resumeDraft(draft);
                  goToSection('theme');
                }}
              >
                Continue
              </Button>
            </div>
          </div>
        )}

        {appLibrary && (
          <AppLibrary
            onOpen={async ({ meta, document }) => {
              if (!(await confirmReplacingDraft())) return;
              openDocument(document, 'app.json', undefined, meta);
              goToSection('map');
            }}
          />
        )}

        <div className={cn('grid gap-4 sm:grid-cols-2', webMapImport && 'lg:grid-cols-3')}>
          <ChoiceCard
            icon={<SparklesIcon />}
            title="New app"
            description="Starts with a basemap and the everyday widgets."
          >
            <form
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                void open(createBlankApp(title.trim() || undefined));
              }}
            >
              <Label htmlFor="new-app-title" className="sr-only">
                App title
              </Label>
              <Input
                id="new-app-title"
                placeholder="App title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
              <Button type="submit" className="w-full">
                Create app
              </Button>
            </form>
          </ChoiceCard>
          <ChoiceCard
            icon={<FileJsonIcon />}
            title={appLibrary ? 'Upload an app' : 'Open an app'}
            description={
              appLibrary
                ? 'Add an app.json to your apps, for example one made by the Web AppBuilder migrator.'
                : 'Keep editing an app.json you saved before, or one made by the Web AppBuilder migrator.'
            }
          >
            <Button variant="outline" className="w-full" onClick={() => fileInput.current?.click()}>
              <UploadIcon /> Choose a file
            </Button>
          </ChoiceCard>
          {webMapImport && (
            <ChoiceCard
              icon={<GlobeIcon />}
              title="Import a Web AppBuilder app"
              className="sm:col-span-2 lg:col-span-1"
              description="Paste the link of an app on ArcGIS Online or Enterprise. Its theme, widgets and web map are converted, with a report of what changed."
            >
              <Button variant="outline" className="w-full" onClick={() => setImporting(true)}>
                <LinkIcon /> Paste a link
              </Button>
            </ChoiceCard>
          )}
        </div>
        {importing && (
          <ImportAppDialog
            open
            onClose={() => setImporting(false)}
            onImported={({ config, report }) => void open(config, 'app.json', report)}
          />
        )}
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            void openFile(event.target.files?.[0]);
            // Choosing the same file again must also count as a change.
            event.target.value = '';
          }}
        />
        <VersionFooter />
      </div>
    </main>
  );
}
