import type { WebMapReference } from '@ignaciofagian/gisbuilder-config';
import { DownloadIcon, LoaderCircleIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { errorMessage } from '@/lib/async';
import { Field, FieldError } from '~/components/form';
import { useBuilder, useDocument } from '~/state/store';
import { applyWebMapImport, fetchWebMap, type ImportOptions } from '~/state/webmap-ops';

const DEFAULT_PORTAL = 'https://www.arcgis.com';

/**
 * Links an ArcGIS web map: its layers (with their groups, styles and popups)
 * are converted by the migrator, and the map remembers where they came from so
 * they can be imported again later.
 */
export function ImportWebMapDialog({
  open,
  linked,
  onClose,
}: {
  open: boolean;
  linked?: WebMapReference;
  onClose: () => void;
}) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const hasLayers = (document.layers ?? []).length > 0;
  const [input, setInput] = useState(linked?.itemId ?? '');
  const [portal, setPortal] = useState(linked?.portalUrl ?? DEFAULT_PORTAL);
  const [mode, setMode] = useState<ImportOptions['mode']>(linked || !hasLayers ? 'replace' : 'add');
  const [useBasemapAndView, setUseBasemapAndView] = useState(!linked && !hasLayers);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const imported = await fetchWebMap(input.trim(), portal.trim() || undefined);
      update((doc) => applyWebMapImport(doc, imported, { mode, useBasemapAndView }));
      toast.success(`Imported ${imported.layers.length} layers from “${imported.title}”.`, {
        description:
          imported.notes.length > 0
            ? `${imported.notes.length} things could not be converted exactly. Check those layers.`
            : undefined,
      });
      onClose();
    } catch (problem) {
      setError(errorMessage(problem));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="max-w-lg">
        <form onSubmit={(event) => void submit(event)} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{linked ? 'Import the web map again' : 'Use an ArcGIS web map'}</DialogTitle>
            <DialogDescription>
              Its layers, groups, styles and popups are converted to open formats. The app keeps working
              without ArcGIS Online.
            </DialogDescription>
          </DialogHeader>

          <Field
            label="Web map"
            hint="An item id, the item page link, or a Web AppBuilder app link. Must be shared publicly."
          >
            {(id) => (
              <Input
                id={id}
                autoFocus
                required
                placeholder="Item id or link"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                className="font-mono text-xs"
              />
            )}
          </Field>
          <Field label="Portal" hint="Only for ArcGIS Enterprise; links already include it.">
            {(id) => (
              <Input
                id={id}
                value={portal}
                onChange={(event) => setPortal(event.target.value)}
                className="font-mono text-xs"
              />
            )}
          </Field>

          {hasLayers && (
            <Field label="Your current layers">
              {(id) => (
                <ToggleGroup
                  id={id}
                  type="single"
                  variant="outline"
                  size="sm"
                  value={mode}
                  onValueChange={(value) => value && setMode(value as ImportOptions['mode'])}
                  className="w-full"
                >
                  <ToggleGroupItem value="add" className="flex-1">
                    Keep them, add these
                  </ToggleGroupItem>
                  <ToggleGroupItem value="replace" className="flex-1">
                    Replace them
                  </ToggleGroupItem>
                </ToggleGroup>
              )}
            </Field>
          )}
          <Field label="Also use its basemap and starting view" inline>
            {(id) => <Switch id={id} checked={useBasemapAndView} onCheckedChange={setUseBasemapAndView} />}
          </Field>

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
      </DialogContent>
    </Dialog>
  );
}
