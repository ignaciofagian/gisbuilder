import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { errorMessage } from '@/lib/async';
import {
  LibraryError,
  deleteApp,
  listApps,
  loadApp,
  publishApp,
  publishedUrl,
  unpublishApp,
  type LibraryApp,
} from '~/state/library';
import type { RowActions } from './RowMenu';

export type LoadedApp = Awaited<ReturnType<typeof loadApp>>;

/**
 * The apps of the server library and what can be done with each one. Every
 * action shows its own outcome as a toast and refreshes the list when it
 * changes it. An app with a request in flight is "busy" until it settles.
 */
export function useAppLibrary(onOpen: (app: LoadedApp) => void | Promise<void>) {
  const [apps, setApps] = useState<LibraryApp[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // One entry per app with a request in flight, so finishing one never frees another.
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());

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

  const run = async (app: LibraryApp, action: () => Promise<void>): Promise<void> => {
    if (busyIds.has(app.id)) return;
    setBusyIds((ids) => new Set(ids).add(app.id));
    try {
      await action();
    } catch (reason) {
      const issues = reason instanceof LibraryError ? reason.issues : [];
      toast.error(
        errorMessage(reason),
        issues.length > 0 ? { description: issues.slice(0, 3).join('\n') } : {},
      );
    } finally {
      setBusyIds((ids) => {
        const next = new Set(ids);
        next.delete(app.id);
        return next;
      });
    }
  };

  const open = (app: LibraryApp): void => {
    void run(app, async () => onOpen(await loadApp(app.id)));
  };

  const publish = (app: LibraryApp): void => {
    void run(app, async () => {
      await publishApp(app.id);
      toast.success(`“${app.title}” is published.`, {
        action: { label: 'View', onClick: () => window.open(publishedUrl(app.id), '_blank', 'noopener') },
      });
      refresh();
    });
  };

  const unpublish = (app: LibraryApp): void => {
    if (!window.confirm(`Unpublish “${app.title}”? Its link stops working until you publish it again.`))
      return;
    void run(app, async () => {
      await unpublishApp(app.id);
      toast.success(`“${app.title}” is no longer published.`);
      refresh();
    });
  };

  const remove = (app: LibraryApp): void => {
    const warning = app.publishedAt ? ' It is also removed from where it is published.' : '';
    if (!window.confirm(`Delete “${app.title}”? This cannot be undone.${warning}`)) return;
    void run(app, async () => {
      await deleteApp(app.id);
      toast.success(`“${app.title}” was deleted.`);
      refresh();
    });
  };

  const copyLink = (app: LibraryApp): void => {
    navigator.clipboard.writeText(publishedUrl(app.id)).then(
      () => toast.success('Link copied.'),
      () => toast.error('The link could not be copied.'),
    );
  };

  const actionsFor = (app: LibraryApp): RowActions => ({
    onPublish: () => publish(app),
    onUnpublish: () => unpublish(app),
    onCopyLink: () => copyLink(app),
    onDelete: () => remove(app),
  });

  return {
    apps,
    error,
    isBusy: (app: LibraryApp) => busyIds.has(app.id),
    open,
    actionsFor,
  };
}
