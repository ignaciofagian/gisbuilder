import { SearchIcon } from 'lucide-react';
import { useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { widgetRegistry } from '~/registries';
import { openWidgetSettings } from '~/router';
import { useBuilder, useDocument } from '~/state/store';
import { addWidget, canPlaceIn, type WidgetGroup } from '~/state/widget-ops';
import { WidgetBadgeIcon } from './WidgetBadgeIcon';
import { GROUP_LABELS } from './groups';

/**
 * The widget catalog (WAB's "Choose widget" dialog). Opened from a group's
 * "+", it only lists widgets that can go there.
 */
export function AddWidgetDialog({
  group,
  onClose,
}: {
  group: WidgetGroup | 'any' | null;
  onClose: () => void;
}) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const [query, setQuery] = useState('');

  const used = new Set((document.widgets ?? []).map((widget) => widget.type));
  const definitions = widgetRegistry
    .list()
    .filter((definition) => group === null || group === 'any' || canPlaceIn(definition, group))
    .filter((definition) =>
      `${definition.title} ${definition.description ?? ''}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => a.title.localeCompare(b.title));

  const add = (type: string): void => {
    const definition = widgetRegistry.get(type);
    if (!definition) return;
    let addedId = '';
    update((doc) => {
      const result = addWidget(doc, definition, group && group !== 'any' ? group : undefined);
      addedId = result.id;
      return result.document;
    });
    onClose();
    openWidgetSettings(addedId);
  };

  return (
    <Dialog open={group !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-4 sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Add a widget</DialogTitle>
          <DialogDescription>
            {group && group !== 'any'
              ? `Widgets that can go in: ${GROUP_LABELS[group]}.`
              : 'Pick a tool to add to your app.'}
          </DialogDescription>
        </DialogHeader>
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            placeholder="Search widgets"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-9"
          />
        </div>
        <div className="-mx-1 grid min-h-0 auto-rows-fr grid-cols-2 gap-2 overflow-y-auto px-1 pb-1 sm:grid-cols-3 lg:grid-cols-4">
          {definitions.map((definition) => {
            const singletonTaken = definition.singleton === true && used.has(definition.type);
            return (
              <button
                key={definition.type}
                type="button"
                disabled={singletonTaken}
                onClick={() => add(definition.type)}
                className={cn(
                  'flex h-full items-start gap-2.5 rounded-lg border p-2.5 text-left outline-none transition focus-visible:ring-[3px] focus-visible:ring-ring/50',
                  singletonTaken ? 'opacity-50' : 'hover:border-primary/50 hover:bg-primary/5',
                )}
              >
                <WidgetBadgeIcon type={definition.type} className="size-7" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium">{definition.title}</span>
                    {used.has(definition.type) && (
                      <span className="shrink-0 rounded bg-muted px-1 text-[10px] text-muted-foreground">
                        {singletonTaken ? 'added' : 'in use'}
                      </span>
                    )}
                  </span>
                  {definition.description && (
                    <span
                      className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted-foreground"
                      title={definition.description}
                    >
                      {definition.description}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
          {definitions.length === 0 && (
            <p className="col-span-full py-6 text-center text-sm text-muted-foreground">
              No widgets match “{query}”.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
