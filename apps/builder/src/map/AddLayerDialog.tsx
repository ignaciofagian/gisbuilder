import type { LayerInput } from '@ignaciofagian/gisbuilder-config';
import { CheckIcon, LoaderCircleIcon, SearchIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { FieldError } from '~/components/form';
import { openGroup, openLayer } from '~/router';
import { addGroup, addLayer } from '~/state/layer-ops';
import { useBuilder } from '~/state/store';
import { describeSource, probeUrl, wmsLayer, type ProbeResult } from './layer-sources';
import { SOURCE_ICONS } from './source-icons';

const EXAMPLES = [
  { label: 'ArcGIS layer', example: 'https://…/FeatureServer/0' },
  { label: 'ArcGIS service', example: 'https://…/MapServer' },
  { label: 'WMS', example: 'https://…/wms' },
  { label: 'Tiles', example: 'https://…/{z}/{x}/{y}.png' },
  { label: 'GeoJSON', example: 'https://…/data.geojson' },
];

/**
 * Adds layers from a link: the builder asks the service what it is and
 * proposes the layers, with a starting style. `parentId` puts them in a group.
 */
export function AddLayerDialog({
  open,
  parentId,
  onClose,
}: {
  open: boolean;
  parentId: string | null;
  onClose: () => void;
}) {
  const update = useBuilder((state) => state.update);
  const [url, setUrl] = useState('');
  const [probing, setProbing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProbeResult | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());

  const reset = (): void => {
    setUrl('');
    setResult(null);
    setError(null);
    setChosen(new Set());
  };

  const close = (): void => {
    reset();
    onClose();
  };

  const check = async (event?: FormEvent): Promise<void> => {
    event?.preventDefault();
    if (!url.trim()) return;
    setProbing(true);
    setError(null);
    setResult(null);
    try {
      const probed = await probeUrl(url);
      setResult(probed);
      setChosen(
        new Set(
          probed.kind === 'layers'
            ? probed.layers.map((layer) => layer.id)
            : probed.options.slice(0, 1).map((option) => option.name),
        ),
      );
    } catch (problem) {
      setError(errorMessage(problem));
    } finally {
      setProbing(false);
    }
  };

  const toAdd: LayerInput[] =
    result === null
      ? []
      : result.kind === 'layers'
        ? result.layers.filter((layer) => chosen.has(layer.id))
        : chosen.size > 0
          ? [wmsLayer(result, [...chosen])]
          : [];

  const add = (): void => {
    if (!result || toAdd.length === 0) return;
    const grouped = toAdd.length > 1;
    let openId = '';
    update((doc) => {
      let next = doc;
      let target = parentId;
      // Several layers from one service go together in a new group.
      if (grouped) {
        [next, target] = addGroup(next, result.serviceTitle, parentId);
        openId = target;
      }
      for (const layer of [...toAdd].reverse()) {
        const [withLayer, id] = addLayer(next, layer, target);
        next = withLayer;
        if (toAdd.length === 1) openId = id;
      }
      return next;
    });
    toast.success(
      toAdd.length === 1
        ? `Added “${toAdd[0]!.title}”.`
        : `Added ${toAdd.length} layers in “${result.serviceTitle}”.`,
    );
    close();
    if (grouped) openGroup(openId);
    else openLayer(openId);
  };

  const options =
    result?.kind === 'layers'
      ? result.layers.map((layer) => ({
          value: layer.id,
          title: layer.title,
          detail: describeSource(layer.source),
          Icon: SOURCE_ICONS[layer.source.type],
        }))
      : (result?.options.map((option) => ({
          value: option.name,
          title: option.title,
          detail: option.name,
          Icon: SOURCE_ICONS.wms,
        })) ?? []);

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent className="max-w-lg gap-4">
        <DialogHeader>
          <DialogTitle>Add a layer</DialogTitle>
          <DialogDescription>
            Paste the link to a map service or a data file. The builder works out what it is.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void check(event)} className="flex gap-2">
          <Input
            autoFocus
            aria-label="Service or file link"
            placeholder="https://…"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              setResult(null);
              setError(null);
            }}
            className="font-mono text-xs"
          />
          <Button type="submit" variant={result ? 'outline' : 'default'} disabled={probing || !url.trim()}>
            {probing ? <LoaderCircleIcon className="animate-spin" /> : <SearchIcon />}
            Check
          </Button>
        </form>

        {!result && !error && (
          <div className="flex flex-wrap gap-1.5">
            {EXAMPLES.map(({ label, example }) => (
              <span
                key={label}
                title={example}
                className="rounded-full border px-2 py-0.5 text-[11px] text-muted-foreground"
              >
                {label}
              </span>
            ))}
          </div>
        )}
        {error && <FieldError message={error} />}

        {result && (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              {result.kind === 'wms'
                ? 'Pick the layers to draw. Several are drawn together as one layer.'
                : 'Found:'}
            </p>
            <ul className="max-h-64 space-y-1 overflow-y-auto rounded-lg border p-1">
              {options.map(({ value, title, detail, Icon }) => (
                <li key={value}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-accent">
                    <Checkbox
                      checked={chosen.has(value)}
                      onCheckedChange={(checked) =>
                        setChosen((current) => {
                          const next = new Set(current);
                          if (checked) next.add(value);
                          else next.delete(value);
                          return next;
                        })
                      }
                    />
                    <Icon className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm">{title}</span>
                      <span className="block truncate text-[11px] text-muted-foreground">{detail}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button onClick={add} disabled={toAdd.length === 0}>
            <CheckIcon />
            {toAdd.length > 1 ? `Add ${toAdd.length} layers` : 'Add layer'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
