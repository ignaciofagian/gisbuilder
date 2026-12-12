import { DownloadIcon, LoaderCircleIcon } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/lib/async';
import { Field, FieldError } from '~/components/form';
import { fetchApp, type AppImport } from '~/state/app-import';
import { MigrationReportView, MigrationSummary } from './MigrationReportView';

const DEFAULT_PORTAL = 'https://www.arcgis.com';

/** Seconds since `running` became true, updated every second. */
function useElapsedSeconds(running: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => {
      window.clearInterval(timer);
      setSeconds(0);
    };
  }, [running]);
  return seconds;
}

/**
 * Imports a whole Web AppBuilder app: the converter service turns its theme,
 * widgets, web map and settings into an app.json. The migration report is
 * shown before the app opens, and stays available in the editor.
 */
export function ImportAppDialog({
  open,
  onClose,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  onImported: (imported: AppImport) => void;
}) {
  const [input, setInput] = useState('');
  const [portal, setPortal] = useState(DEFAULT_PORTAL);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AppImport | null>(null);
  const elapsed = useElapsedSeconds(busy);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const portalUrl = portal.trim();
      setResult(
        await fetchApp(input.trim(), portalUrl && portalUrl !== DEFAULT_PORTAL ? portalUrl : undefined),
      );
    } catch (problem) {
      setError(errorMessage(problem));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {result ? `Migrated “${result.report.title}”` : 'Import a Web AppBuilder app'}
          </DialogTitle>
          <DialogDescription>
            {result
              ? 'Review what could not be migrated exactly, then open the app to keep editing it.'
              : 'Its theme, widgets, web map and settings are converted to a GisBuilder app. The original app is not changed.'}
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <>
            <MigrationSummary report={result.report} />
            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <MigrationReportView report={result.report} />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setResult(null)}>
                Import another
              </Button>
              <Button type="button" onClick={() => onImported(result)}>
                Open the app
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={(event) => void submit(event)} className="grid gap-4">
            <Field
              label="App"
              hint="The link of the Web AppBuilder app, its item id, or its config.json link. Must be shared publicly."
            >
              {(id) => (
                <Input
                  id={id}
                  autoFocus
                  required
                  disabled={busy}
                  placeholder="https://…/apps/webappviewer/index.html?id=…"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  className="font-mono text-xs"
                />
              )}
            </Field>
            <Field label="Portal" hint="Only for item ids of ArcGIS Enterprise; links already include it.">
              {(id) => (
                <Input
                  id={id}
                  disabled={busy}
                  value={portal}
                  onChange={(event) => setPortal(event.target.value)}
                  className="font-mono text-xs"
                />
              )}
            </Field>

            {busy && (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <LoaderCircleIcon className="size-4 animate-spin" />
                Reading the app, its web map and its widgets…{elapsed > 0 && ` ${elapsed} s`}
              </p>
            )}
            {error && <FieldError message={error} />}

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
                Cancel
              </Button>
              <Button type="submit" disabled={busy || !input.trim()}>
                {busy ? <LoaderCircleIcon className="animate-spin" /> : <DownloadIcon />}
                {busy ? 'Importing…' : 'Import'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
