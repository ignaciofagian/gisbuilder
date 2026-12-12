import type { BasemapInput } from '@ignaciofagian/gisbuilder-config';
import { CheckIcon, GripVerticalIcon, LinkIcon, PlusIcon, PuzzleIcon } from 'lucide-react';
import { useState, type DragEvent, type FormEvent, type KeyboardEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { dropLineClass, dropZoneOf, isDragOf, startDrag, type DropZone } from '~/components/drag';
import { Section, TabHeader } from '~/components/form';
import { widgetRegistry } from '~/registries';
import { closeInspector, openBasemap, openWidgetSettings } from '~/router';
import { DeleteRowAction } from '~/components/RowAction';
import { useBuilder, useDocument } from '~/state/store';
import { addWidget } from '~/state/widget-ops';
import {
  addBasemap,
  basemapFromUrl,
  basemapUrl,
  placeBasemap,
  removeBasemap,
  setDefaultBasemap,
  shiftBasemap,
} from './basemap-ops';
import { BasemapThumb } from './BasemapThumb';
import { BASEMAP_PRESETS } from './presets';

const DRAG_TYPE = 'application/x-gisbuilder-basemap';

/**
 * The background maps: the one the app opens with, and the others people can
 * switch to with the Basemaps widget (in the order listed here).
 */
export function BasemapsSection({ selectedId }: { selectedId?: string }) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const basemaps = document.map.basemaps ?? [];
  const activeId = document.map.activeBasemapId;
  const used = new Set(basemaps.map(basemapUrl));
  const hasGallery = (document.widgets ?? []).some((widget) => widget.type === 'basemap-gallery');

  const add = (basemap: BasemapInput): void => {
    let id = '';
    update((doc) => {
      const [next, newId] = addBasemap(doc, structuredClone(basemap));
      id = newId;
      return next;
    });
    toast.success(`Added “${basemap.title}”.`);
    openBasemap(id);
  };

  const addGallery = (): void => {
    const definition = widgetRegistry.get('basemap-gallery');
    if (!definition) return;
    let id = '';
    update((doc) => {
      const result = addWidget(doc, definition);
      id = result.id;
      return result.document;
    });
    openWidgetSettings(id);
  };

  return (
    <>
      <TabHeader
        title="Basemaps"
        description="The background map. The app opens with the default one; people can switch to the others."
      />

      <Section title={`In your app · ${basemaps.length}`}>
        <BasemapList basemaps={basemaps} activeId={activeId} selectedId={selectedId} />
        {basemaps.length > 1 && !hasGallery && (
          <div className="flex items-center gap-2 rounded-md bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-800 dark:text-amber-300">
            <PuzzleIcon className="size-3.5 shrink-0" />
            <span className="flex-1">People need the Basemaps widget to switch between them.</span>
            <Button size="xs" variant="outline" onClick={addGallery}>
              Add it
            </Button>
          </div>
        )}
      </Section>

      <Section
        title="Add a basemap"
        description="Free to use, no account needed. Check each provider’s terms for heavy use."
      >
        <div className="grid grid-cols-2 gap-1.5">
          {BASEMAP_PRESETS.map((preset) => {
            const added = used.has(basemapUrl(preset.basemap));
            return (
              <button
                key={preset.basemap.id}
                type="button"
                disabled={added}
                onClick={() => add(preset.basemap)}
                title={preset.description}
                className={cn(
                  'group/preset flex flex-col overflow-hidden rounded-md border text-left transition',
                  added ? 'opacity-60' : 'hover:border-primary/50 hover:shadow-sm',
                )}
              >
                <span className="relative">
                  <BasemapThumb
                    basemap={preset.basemap}
                    swatch={preset.swatch}
                    className="h-14 w-full rounded-none border-0"
                  />
                  {added && (
                    <span className="absolute top-1 right-1 flex items-center gap-0.5 rounded bg-background/90 px-1 text-[10px] font-medium">
                      <CheckIcon className="size-3" />
                      Added
                    </span>
                  )}
                </span>
                <span className="px-2 py-1.5">
                  <span className="block truncate text-xs font-medium">{preset.basemap.title}</span>
                  <span className="block truncate text-[10px] text-muted-foreground">{preset.provider}</span>
                </span>
              </button>
            );
          })}
        </div>
        <CustomBasemapForm onAdd={add} />
      </Section>
    </>
  );
}

function CustomBasemapForm({ onAdd }: { onAdd: (basemap: BasemapInput) => void }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!URL.canParse(url.trim().replace(/[{}]/g, ''))) {
      setError('Paste a full link, starting with https://');
      return;
    }
    onAdd(basemapFromUrl(url, 'Custom basemap'));
    setUrl('');
  };

  return (
    <form onSubmit={submit} className="space-y-1">
      <div className="flex gap-1.5">
        <div className="relative flex-1">
          <LinkIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            aria-label="Your own basemap link"
            placeholder="Your own: tiles {z}/{x}/{y} or style.json"
            value={url}
            onChange={(event) => {
              setUrl(event.target.value);
              setError(null);
            }}
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Button type="submit" size="sm" variant="outline" disabled={!url.trim()}>
          <PlusIcon />
          Add
        </Button>
      </div>
      {error && <p className="text-[11px] text-destructive">{error}</p>}
    </form>
  );
}

function BasemapList({
  basemaps,
  activeId,
  selectedId,
}: {
  basemaps: BasemapInput[];
  activeId: string;
  selectedId?: string;
}) {
  const update = useBuilder((state) => state.update);
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; zone: DropZone; beforeId: string | null } | null>(null);

  const onDragOver = (event: DragEvent<HTMLElement>, index: number): void => {
    if (!dragId || !isDragOf(event, DRAG_TYPE)) return;
    event.preventDefault();
    const zone = dropZoneOf(event);
    const id = basemaps[index]!.id;
    const beforeId = zone === 'before' ? id : (basemaps[index + 1]?.id ?? null);
    if (drop?.id !== id || drop.zone !== zone) setDrop({ id, zone, beforeId });
  };

  return (
    <ul
      aria-label="Basemaps in your app"
      onDrop={(event) => {
        if (!dragId || !drop) return;
        event.preventDefault();
        const { beforeId } = drop;
        const id = dragId;
        update((doc) => placeBasemap(doc, id, beforeId));
        setDragId(null);
        setDrop(null);
      }}
      className="-mx-1.5 space-y-0.5"
    >
      {basemaps.map((basemap, index) => {
        const isDefault = basemap.id === activeId;
        const selected = basemap.id === selectedId;
        const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
          if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
          event.preventDefault();
          update((doc) => shiftBasemap(doc, basemap.id, event.key === 'ArrowUp' ? -1 : 1));
        };
        return (
          <li
            key={basemap.id}
            draggable
            onDragStart={(event) => {
              startDrag(event, DRAG_TYPE, basemap.id);
              setDragId(basemap.id);
            }}
            onDragEnd={() => {
              setDragId(null);
              setDrop(null);
            }}
            onDragOver={(event) => onDragOver(event, index)}
            className={cn(
              'group/row relative',
              dropLineClass(drop?.id === basemap.id ? drop.zone : null),
              dragId === basemap.id && 'opacity-40',
            )}
          >
            <div
              className={cn(
                'flex h-10 items-center gap-1.5 rounded-md pr-1 pl-0.5 transition-colors',
                selected ? 'bg-primary/10 text-primary' : 'hover:bg-accent',
              )}
            >
              <GripVerticalIcon
                aria-hidden
                className="size-3.5 shrink-0 cursor-grab text-muted-foreground/30 group-hover/row:text-muted-foreground"
              />
              <button
                type="button"
                onClick={() => openBasemap(basemap.id)}
                onKeyDown={onKeyDown}
                aria-current={selected || undefined}
                className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <BasemapThumb basemap={basemap} className="h-7 w-10" />
                <span className="truncate text-[13px]">{basemap.title}</span>
              </button>
              {isDefault ? (
                <span className="shrink-0 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                  Default
                </span>
              ) : (
                <Button
                  variant="ghost"
                  size="xs"
                  className="shrink-0 text-[11px] text-muted-foreground opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100"
                  onClick={() => update((doc) => setDefaultBasemap(doc, basemap.id))}
                >
                  Set default
                </Button>
              )}
              <DeleteRowAction
                label={`Remove ${basemap.title}`}
                tooltip={basemaps.length === 1 ? 'An app needs at least one basemap' : undefined}
                disabled={basemaps.length === 1}
                onDelete={() => {
                  if (selected) closeInspector();
                  update((doc) => removeBasemap(doc, basemap.id));
                  toast(`Removed “${basemap.title}”.`, {
                    action: { label: 'Undo', onClick: () => useBuilder.getState().undo() },
                  });
                }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
