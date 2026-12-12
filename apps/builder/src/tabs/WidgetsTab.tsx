import type { MapCorner, WidgetInstanceInput } from '@ignaciofagian/gisbuilder-config';
import { Columns3Icon, EyeIcon, EyeOffIcon, GripVerticalIcon, PlusIcon, Rows3Icon } from 'lucide-react';
import { useState, type DragEvent, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { useIssues } from '~/app/issues';
import { dropLineClass, dropZoneOf, isDragOf, startDrag, type DropZone } from '~/components/drag';
import { Section, TabHeader } from '~/components/form';
import { widgetRegistry } from '~/registries';
import { closeInspector, openWidgetSettings } from '~/router';
import { DeleteRowAction, RowAction } from '~/components/RowAction';
import { toast } from 'sonner';
import { useBuilder, useDocument } from '~/state/store';
import { issuesUnder } from '~/state/validation';
import {
  MAP_CORNERS,
  canPlaceIn,
  moveWidget,
  placeWidget,
  removeWidget,
  updateWidget,
  widgetsInGroup,
  type WidgetGroup,
} from '~/state/widget-ops';
import { AddWidgetDialog } from '~/widgets/AddWidgetDialog';
import { GROUP_HINTS, GROUP_LABELS } from '~/widgets/groups';
import { WidgetBadgeIcon, widgetTitle } from '~/widgets/WidgetBadgeIcon';

const DRAG_TYPE = 'application/x-gisbuilder-widget';

const CORNER_LABELS: Record<MapCorner, string> = {
  'top-left': 'Top left',
  'top-right': 'Top right',
  'bottom-left': 'Bottom left',
  'bottom-right': 'Bottom right',
};

/**
 * WAB's Widget tab: every widget listed where it appears in the app (each map
 * corner, the toolbar, the bottom drawer, the start screen). Drag a row to move
 * it, click it to edit it in the inspector. Alt+↑/↓ moves the focused row.
 */
export function WidgetsTab({ selectedId }: { selectedId?: string }) {
  const [addTo, setAddTo] = useState<WidgetGroup | 'any' | null>(null);
  // The widget being dragged, so drop zones can tell whether they take it.
  const [dragging, setDragging] = useState<WidgetInstanceInput | null>(null);
  const context: GroupContext = { selectedId, dragging, setDragging, onAdd: setAddTo };

  return (
    <>
      <TabHeader
        title="Widgets"
        description="The tools in your app, listed where they appear. Drag to move them, click one to set it up."
        actions={
          <Button size="sm" onClick={() => setAddTo('any')}>
            <PlusIcon />
            Add
          </Button>
        }
      />

      <Section title="On the map" description="Small buttons over the map, in its four corners.">
        <div className="space-y-1.5">
          {MAP_CORNERS.map((corner) => (
            <WidgetGroupList
              key={corner}
              group={`map-control:${corner}`}
              label={CORNER_LABELS[corner]}
              corner={corner}
              compact
              {...context}
            />
          ))}
        </div>
      </Section>
      <Section
        title="Buttons on the map"
        description="Icons over the map that open their tool in a window of its own, one at a time, apart from the toolbar."
        actions={<MapButtonDirectionToggle />}
      >
        <div className="space-y-1.5">
          {MAP_CORNERS.map((corner) => (
            <WidgetGroupList
              key={corner}
              group={`map-button:${corner}`}
              label={CORNER_LABELS[corner]}
              corner={corner}
              compact
              {...context}
            />
          ))}
        </div>
      </Section>
      {(['panel', 'dock', 'overlay'] as const).map((group) => (
        <Section key={group} title={GROUP_LABELS[group]} description={GROUP_HINTS[group]}>
          <WidgetGroupList group={group} {...context} />
        </Section>
      ))}

      <AddWidgetDialog group={addTo} onClose={() => setAddTo(null)} />
    </>
  );
}

/**
 * How the buttons of a corner line up: in a row beside the zoom buttons, as
 * Web AppBuilder places its on-screen widgets, or in a column under them.
 */
function MapButtonDirectionToggle() {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const direction = document.layout?.mapButtons ?? 'horizontal';
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      aria-label="Line up the buttons"
      value={direction}
      onValueChange={(value) =>
        value &&
        update((doc) => ({
          ...doc,
          layout: { ...doc.layout, mapButtons: value as 'horizontal' | 'vertical' },
        }))
      }
    >
      <ToggleGroupItem value="horizontal" aria-label="In a row" title="In a row, beside the zoom buttons">
        <Columns3Icon />
      </ToggleGroupItem>
      <ToggleGroupItem value="vertical" aria-label="In a column" title="In a column, under the zoom buttons">
        <Rows3Icon />
      </ToggleGroupItem>
    </ToggleGroup>
  );
}

interface GroupContext {
  selectedId?: string;
  dragging: WidgetInstanceInput | null;
  setDragging: (widget: WidgetInstanceInput | null) => void;
  onAdd: (group: WidgetGroup) => void;
}

/** A tiny map frame with a dot in the corner the list stands for. */
function CornerGlyph({ corner }: { corner: MapCorner }) {
  const [vertical, horizontal] = corner.split('-');
  return (
    <span aria-hidden className="relative size-3 shrink-0 rounded-[3px] border border-current">
      <span
        className={cn(
          'absolute size-1 rounded-full bg-current',
          vertical === 'top' ? 'top-px' : 'bottom-px',
          horizontal === 'left' ? 'left-px' : 'right-px',
        )}
      />
    </span>
  );
}

function WidgetGroupList({
  group,
  label,
  corner,
  compact,
  selectedId,
  dragging,
  setDragging,
  onAdd,
}: GroupContext & {
  group: WidgetGroup;
  label?: string;
  corner?: MapCorner;
  compact?: boolean;
}) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const widgets = widgetsInGroup(document, group);
  const [dropAt, setDropAt] = useState<{ beforeId: string | null; zone: DropZone } | null>(null);

  const definition = dragging ? widgetRegistry.get(dragging.type) : undefined;
  const accepts = dragging !== null && definition !== undefined && canPlaceIn(definition, group);
  const canAdd = widgetRegistry.list().some((candidate) => canPlaceIn(candidate, group));

  const onDragOver = (event: DragEvent<HTMLElement>, beforeId: string | null, zone: DropZone): void => {
    if (!accepts || !isDragOf(event, DRAG_TYPE)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    if (dropAt?.beforeId !== beforeId || dropAt.zone !== zone) setDropAt({ beforeId, zone });
  };

  const onDrop = (event: DragEvent<HTMLElement>): void => {
    if (!accepts || !dragging) return;
    event.preventDefault();
    event.stopPropagation();
    const id = dragging.id;
    const beforeId = dropAt?.beforeId ?? null;
    update((doc) => placeWidget(doc, id, group, beforeId));
    setDropAt(null);
    setDragging(null);
  };

  // The line shows on the row the widget would land before, or after the last row.
  const lineFor = (index: number): DropZone | null => {
    if (!dropAt) return null;
    if (dropAt.beforeId === widgets[index]!.id) return 'before';
    return dropAt.beforeId === null && index === widgets.length - 1 ? 'after' : null;
  };

  return (
    <div
      onDragOver={(event) => onDragOver(event, null, 'after')}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropAt(null);
      }}
      onDrop={onDrop}
      className={cn(
        'rounded-lg transition-[opacity,background-color,border-color]',
        compact && 'border bg-muted/40 p-1',
        dragging && !accepts && 'opacity-40',
        dragging && accepts && compact && 'border-primary/40 bg-primary/5',
      )}
    >
      {label && (
        <div className="flex h-6 items-center gap-1.5 pr-0.5 pl-1.5 text-[11px] font-medium text-muted-foreground">
          {corner && <CornerGlyph corner={corner} />}
          <span className="flex-1 truncate">{label}</span>
          {widgets.length === 0 && (
            <span
              className={cn(
                'text-[11px] font-normal',
                dragging && accepts ? 'text-primary' : 'text-muted-foreground/70',
              )}
            >
              {dragging && accepts ? 'Drop here' : 'Empty'}
            </span>
          )}
          {canAdd && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={`Add a widget: ${GROUP_LABELS[group]}`}
                  onClick={() => onAdd(group)}
                >
                  <PlusIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Add here</TooltipContent>
            </Tooltip>
          )}
        </div>
      )}

      {widgets.length > 0 && (
        <ul className="space-y-0.5">
          {widgets.map((widget, index) => (
            <WidgetRow
              key={widget.id}
              widget={widget}
              compact={compact}
              selected={widget.id === selectedId}
              dropZone={lineFor(index)}
              onDragStart={() => setDragging(widget)}
              onDragEnd={() => {
                setDragging(null);
                setDropAt(null);
              }}
              onDragOver={(event) => {
                const zone = dropZoneOf(event);
                onDragOver(event, zone === 'before' ? widget.id : (widgets[index + 1]?.id ?? null), zone);
              }}
            />
          ))}
        </ul>
      )}

      {widgets.length === 0 && !compact && (
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => onAdd(group)}
          className={cn(
            'flex w-full items-center justify-center gap-1 rounded-md border border-dashed text-[11px] text-muted-foreground transition-colors',
            compact ? 'h-8' : 'h-9',
            canAdd && 'hover:border-primary/50 hover:text-primary',
            dragging && accepts && 'border-primary bg-primary/5 text-primary',
          )}
        >
          {dragging && accepts ? (
            'Drop here'
          ) : canAdd ? (
            <>
              <PlusIcon className="size-3" />
              Add
            </>
          ) : (
            'No widget can go here'
          )}
        </button>
      )}
      {!compact && widgets.length > 0 && canAdd && (
        <button
          type="button"
          onClick={() => onAdd(group)}
          className="mt-0.5 flex h-7 w-full items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <PlusIcon className="size-3.5" />
          Add widget
        </button>
      )}
    </div>
  );
}

function WidgetRow({
  widget,
  compact,
  selected,
  dropZone,
  onDragStart,
  onDragEnd,
  onDragOver,
}: {
  widget: WidgetInstanceInput;
  compact?: boolean;
  selected: boolean;
  dropZone: DropZone | null;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
}) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const highlight = useBuilder((state) => state.hoverWidget);
  const index = document.widgets?.findIndex((candidate) => candidate.id === widget.id) ?? -1;
  const issueCount = issuesUnder(useIssues(), ['widgets', index]).length;
  const enabled = widget.enabled ?? true;
  const title = widgetTitle(widget);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    update((doc) => moveWidget(doc, widget.id, event.key === 'ArrowUp' ? -1 : 1));
  };

  return (
    <li
      draggable
      onDragStart={(event) => {
        startDrag(event, DRAG_TYPE, widget.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      // Hovering a row outlines the widget in the preview.
      onMouseEnter={() => highlight(widget.id)}
      onMouseLeave={() => highlight(null)}
      className={cn('group/row relative', dropLineClass(dropZone))}
    >
      <div
        className={cn(
          'flex h-8 items-center gap-1 rounded-md pr-0.5 pl-0.5 transition-colors',
          selected
            ? 'bg-primary/10 text-primary ring-1 ring-primary/30'
            : compact
              ? 'bg-background shadow-xs hover:bg-accent'
              : 'hover:bg-accent',
        )}
      >
        <GripVerticalIcon
          aria-hidden
          className="size-3.5 shrink-0 cursor-grab text-muted-foreground/30 group-hover/row:text-muted-foreground"
        />
        <button
          type="button"
          onClick={() => openWidgetSettings(widget.id)}
          onKeyDown={onKeyDown}
          aria-current={selected || undefined}
          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
          title={title}
          className="flex min-w-0 flex-1 items-center gap-2 self-stretch rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <WidgetBadgeIcon widget={widget} className="size-6 rounded [&_svg]:size-3.5" />
          <span
            className={cn(
              'truncate text-[13px]',
              !enabled && 'text-muted-foreground line-through decoration-muted-foreground/50',
            )}
          >
            {title}
          </span>
          {issueCount > 0 && (
            <span
              aria-label={`${issueCount} to fix`}
              className="size-1.5 shrink-0 rounded-full bg-destructive"
            />
          )}
        </button>
        <RowAction
          label={enabled ? `Hide ${title}` : `Show ${title}`}
          tooltip={enabled ? 'Hide in the app' : 'Hidden. Click to show it'}
          pinned={!enabled}
          onClick={() =>
            update((doc) => updateWidget(doc, widget.id, (current) => ({ ...current, enabled: !enabled })))
          }
        >
          {enabled ? <EyeIcon /> : <EyeOffIcon />}
        </RowAction>
        <DeleteRowAction
          label={`Remove ${title}`}
          onDelete={() => {
            if (selected) closeInspector();
            update((doc) => removeWidget(doc, widget.id));
            toast(`Removed “${title}”.`, {
              action: { label: 'Undo', onClick: () => useBuilder.getState().undo() },
            });
          }}
        />
      </div>
    </li>
  );
}
