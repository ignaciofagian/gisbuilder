import { DownloadIcon, ExternalLinkIcon, Trash2Icon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/lib/async';
import { deleteApp, exportUrl, listApps, loadApp, publishedUrl, type LibraryApp } from '~/state/library';

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/**
 * The apps saved on the server (self-hosted server only): open one to keep
 * editing it, see it where it is published, download it as a site, or delete it.
 */
export function AppLibrary({ onOpen }: { onOpen: (app: Awaited<ReturnType<typeof loadApp>>) => void }) {
  const [apps, setApps] = useState<LibraryApp[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(() => {
    listApps().then(
      (list) => {
        setApps(list);
        setError(null);
      },
      (reason: unknown) => setError(errorMessage(reason)),
    );
  }, []);
  useEffect(refresh, [refresh]);

  const open = async (id: string): Promise<void> => {
    setBusyId(id);
    try {
      onOpen(await loadApp(id));
    } catch (reason) {
      toast.error(errorMessage(reason));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (app: LibraryApp): Promise<void> => {
    const warning = app.publishedAt ? ' It is also removed from where it is published.' : '';
    if (!window.confirm(`Delete “${app.title}”? This cannot be undone.${warning}`)) return;
    try {
      await deleteApp(app.id);
      toast.success(`“${app.title}” was deleted.`);
      refresh();
    } catch (reason) {
      toast.error(errorMessage(reason));
    }
  };

  if (error) return <p className="text-sm text-destructive">Your apps could not be loaded: {error}</p>;
  if (!apps || apps.length === 0) return null;

  return (
    <section aria-labelledby="library-title" className="space-y-3">
      <h2 id="library-title" className="text-sm font-semibold text-muted-foreground">
        Your apps
      </h2>
      <ul className="divide-y overflow-hidden rounded-xl border bg-background shadow-xs">
        {apps.map((app) => (
          <li key={app.id} className="flex items-center gap-3 px-4 py-3">
            <button
              type="button"
              className="min-w-0 flex-1 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
              disabled={busyId === app.id}
              onClick={() => void open(app.id)}
            >
              <span className="flex items-center gap-2">
                <span className="truncate text-sm font-medium hover:underline">{app.title}</span>
                {app.publishedAt && <Badge variant="secondary">Published</Badge>}
              </span>
              <span className="block text-xs text-muted-foreground">
                Edited {dateTime.format(new Date(app.updatedAt))}
              </span>
            </button>
            {app.publishedAt && (
              <Button variant="ghost" size="icon-sm" asChild>
                <a
                  href={publishedUrl(app.id)}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`View ${app.title}`}
                >
                  <ExternalLinkIcon />
                </a>
              </Button>
            )}
            <Button variant="ghost" size="icon-sm" asChild>
              <a href={exportUrl(app.id)} download aria-label={`Download ${app.title} as a website`}>
                <DownloadIcon />
              </a>
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Delete ${app.title}`}
              onClick={() => void remove(app)}
            >
              <Trash2Icon />
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busyId === app.id}
              onClick={() => void open(app.id)}
            >
              Open
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
