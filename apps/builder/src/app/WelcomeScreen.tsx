import { FileJsonIcon, GlobeIcon, HistoryIcon, SparklesIcon } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/lib/async';
import { useCapabilities } from '~/capabilities';
import type { AppConfigInput } from '@ignaciofagian/gisbuilder-config';
import { ImportAppDialog } from '~/migration/ImportAppDialog';
import type { MigrationReport } from '~/state/app-import';
import { createApp, type LibraryApp } from '~/state/library';
import { AppLibrary } from './AppLibrary';
import { BuilderColorModeMenu } from './color-mode';
import { clearDraft, loadDraft, readAppFile } from '~/state/persistence';
import { goToSection } from '~/router';
import { useBuilder } from '~/state/store';
import { createBlankApp } from '~/state/templates';

function ChoiceCard({
  icon,
  title,
  description,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col items-start gap-3 rounded-xl border bg-background p-5 text-left shadow-xs outline-none transition hover:border-primary/50 hover:shadow-md focus-visible:ring-[3px] focus-visible:ring-ring/50"
    >
      <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-5">
        {icon}
      </span>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="mt-1 block text-sm text-muted-foreground">{description}</span>
      </span>
    </button>
  );
}

/**
 * First screen: continue the draft, start a new app, open an existing
 * `app.json` or, with the import service, import a Web AppBuilder app.
 */
export function WelcomeScreen() {
  const openDocument = useBuilder((state) => state.open);
  const { webMapImport, appLibrary } = useCapabilities();
  /**
   * Opens a new or imported app. With the server library it is saved there
   * first, so it shows up in the list and is saved as you go.
   */
  const open = async (
    document: AppConfigInput,
    fileName?: string,
    report?: MigrationReport,
    libraryApp?: LibraryApp,
  ): Promise<void> => {
    try {
      const saved = libraryApp ?? (appLibrary ? await createApp(document) : undefined);
      openDocument(document, fileName, report, saved);
      goToSection('theme');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  const [draft] = useState(loadDraft);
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
      <div className="m-auto w-full max-w-2xl space-y-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-primary text-xl font-bold text-primary-foreground">
            M
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Build a web map app</h1>
          <p className="mt-2 text-muted-foreground">
            Pick a theme, add your layers and widgets, and see the result live as you go. No code needed.
          </p>
        </div>

        {/* With the server library, the list of apps replaces the browser draft. */}
        {draft && !appLibrary && (
          <div className="flex items-center gap-3 rounded-xl border bg-background p-4 shadow-xs">
            <HistoryIcon className="size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                Continue “{draft.document.app?.title || 'Untitled app'}”
              </p>
              <p className="text-xs text-muted-foreground">
                Last edited {new Date(draft.savedAt).toLocaleString()}
              </p>
            </div>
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
              onClick={() => void open(draft.document, draft.fileName, undefined, draft.libraryApp)}
            >
              Continue
            </Button>
          </div>
        )}

        {appLibrary && (
          <AppLibrary
            onOpen={({ meta, document }) => {
              openDocument(document, 'app.json', undefined, meta);
              goToSection('map');
            }}
          />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3 rounded-xl border bg-background p-5 shadow-xs">
            <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <SparklesIcon className="size-5" />
            </span>
            <div>
              <p className="font-semibold">New app</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Starts with a basemap and the everyday widgets.
              </p>
            </div>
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
          </div>
          <ChoiceCard
            icon={<FileJsonIcon />}
            title={appLibrary ? 'Upload an app' : 'Open an app'}
            description={
              appLibrary
                ? 'Add an app.json to your apps, for example one made by the Web AppBuilder migrator.'
                : 'Continue editing an app.json you saved before, or one made by the Web AppBuilder migrator.'
            }
            onClick={() => fileInput.current?.click()}
          />
          {webMapImport && (
            <ChoiceCard
              icon={<GlobeIcon />}
              title="Import a Web AppBuilder app"
              description="Paste the link of an app on ArcGIS Online or Enterprise. Its theme, widgets and web map are converted, with a report of what changed."
              onClick={() => setImporting(true)}
            />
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
          onChange={(event) => void openFile(event.target.files?.[0])}
        />
      </div>
    </main>
  );
}
