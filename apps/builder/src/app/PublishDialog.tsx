import { CheckIcon, CopyIcon, DownloadIcon, ExternalLinkIcon, FileJsonIcon, GlobeIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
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
import {
  exportUrl,
  LibraryError,
  publishApp,
  publishedUrl,
  saveApp,
  unpublishApp,
  type LibraryApp,
} from '~/state/library';
import { downloadApp } from '~/state/persistence';
import { useBuilder, useDocument } from '~/state/store';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/**
 * Where an app from the server library goes: published on this server under
 * /apps/<id>/, or downloaded as a static site (or just its app.json) to put
 * on another web server.
 */
export function PublishDialog({ app, onClose }: { app: LibraryApp; onClose: () => void }) {
  const document = useDocument();
  const fileName = useBuilder((state) => state.fileName);
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const url = publishedUrl(app.id);
  const published = Boolean(app.publishedAt);
  // Changes after publishing stay private until the app is published again.
  const outdated = published && app.updatedAt > app.publishedAt!;

  const run = async (action: () => Promise<LibraryApp>, done: string): Promise<void> => {
    setBusy(true);
    setProblems([]);
    try {
      // Publish exactly what is on screen, even if autosave has not caught up yet.
      await saveApp(app.id, document);
      useBuilder.getState().setLibraryApp(await action());
      useBuilder.getState().setSaveState('saved');
      toast.success(done);
    } catch (error) {
      if (error instanceof LibraryError && error.issues.length > 0) setProblems(error.issues);
      else toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const downloadSite = async (): Promise<void> => {
    setBusy(true);
    try {
      // The zip is made from the saved version: save what is on screen first.
      useBuilder.getState().setLibraryApp(await saveApp(app.id, document));
      Object.assign(window.document.createElement('a'), { href: exportUrl(app.id), download: '' }).click();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const copy = async (): Promise<void> => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Publish “{app.title}”</DialogTitle>
          <DialogDescription>
            Publish it on this server, or download it to put it on your own web server.
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-3 rounded-lg border p-4">
          <div className="flex items-start gap-3">
            <GlobeIcon className="mt-0.5 size-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">On this server</p>
              <p className="text-xs text-muted-foreground">
                {published
                  ? `Published ${dateTime.format(new Date(app.publishedAt!))}.${outdated ? ' Your latest changes are not published yet.' : ''}`
                  : 'Not published. Anyone with the link can open it once it is.'}
              </p>
            </div>
          </div>
          {published && (
            <div className="flex gap-2">
              <Input
                readOnly
                value={url}
                aria-label="Address of the published app"
                className="font-mono text-xs"
              />
              <Button variant="outline" size="icon" aria-label="Copy the address" onClick={() => void copy()}>
                {copied ? <CheckIcon /> : <CopyIcon />}
              </Button>
              <Button variant="outline" size="icon" asChild>
                <a href={url} target="_blank" rel="noreferrer" aria-label="Open the published app">
                  <ExternalLinkIcon />
                </a>
              </Button>
            </div>
          )}
          {problems.length > 0 && (
            <div role="alert" className="rounded-md bg-destructive/10 p-3 text-xs text-destructive">
              <p className="font-medium">Fix these first:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {problems.slice(0, 6).map((problem) => (
                  <li key={problem}>{problem}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy || (published && !outdated)}
              onClick={() =>
                void run(() => publishApp(app.id), published ? 'Published the latest changes.' : 'Published.')
              }
            >
              {published ? 'Publish changes' : 'Publish'}
            </Button>
            {published && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => void run(() => unpublishApp(app.id), 'The app is no longer published.')}
              >
                Unpublish
              </Button>
            )}
          </div>
        </section>

        <section className="space-y-3 rounded-lg border p-4">
          <div className="flex items-start gap-3">
            <DownloadIcon className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-medium">On another web server</p>
              <p className="text-xs text-muted-foreground">
                The website is the viewer and your app.json, ready to unzip on any static host.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void downloadSite()}>
              <DownloadIcon />
              Website (.zip)
            </Button>
            <Button size="sm" variant="outline" onClick={() => downloadApp(document, fileName)}>
              <FileJsonIcon />
              app.json
            </Button>
          </div>
        </section>

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
