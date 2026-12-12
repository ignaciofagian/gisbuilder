import {
  ChevronRightIcon,
  EyeIcon,
  EyeOffIcon,
  FolderIcon,
  FolderOpenIcon,
  GripVerticalIcon,
} from 'lucide-react';
import { useState, type DragEvent, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';
import { useIssues } from '~/app/issues';
import { dropLineClass, dropZoneOf, isDragOf, startDrag, type DropZone } from '~/components/drag';
import { closeInspector, openGroup, openLayer, type Selection } from '~/router';
import { DeleteRowAction, RowAction } from '~/components/RowAction';
import { toast } from 'sonner';
import {
  buildTree,
  canDrop,
  countLayers,
  moveNode,
  nodeKey,
  removeGroup,
  removeLayer,
  shiftNode,
  updateLayer,
  type DropTarget,
  type TreeNode,
} from '~/state/layer-ops';
import { useBuilder, useDocument } from '~/state/store';
import { SOURCE_ICONS } from './source-icons';

const DRAG_TYPE = 'application/x-gisbuilder-layer';

/**
 * The layers as the app's legend shows them: top-most first, in groups and
 * sub-groups. Drag rows to reorder them or to move them in and out of groups
 * (drop on the middle of a group to put it inside). Alt+↑/↓ moves the focused
 * row; the inspector's "Group" field moves it between groups.
 */
export function LayerTree({ selection }: { selection?: Selection }) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const tree = buildTree(document.layers ?? [], document.layerGroups ?? []);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ key: string; zone: DropZone; target: DropTarget } | null>(null);
  const selectedKey =
    selection?.kind === 'layer' || selection?.kind === 'group'
      ? nodeKey({ kind: selection.kind, id: selection.id })
      : null;

  const toggle = (id: string): void =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const endDrag = (): void => {
    setDragKey(null);
    setDrop(null);
  };

  const onRowDragOver = (
    event: DragEvent<HTMLElement>,
    node: TreeNode,
    siblings: TreeNode[],
    parentId: string | null,
  ): void => {
    if (!dragKey || !isDragOf(event, DRAG_TYPE)) return;
    const key = nodeKey(node);
    const zone = dropZoneOf(event, node.kind === 'group');
    const index = siblings.indexOf(node);
    const target: DropTarget =
      zone === 'inside' && node.kind === 'group'
        ? { parentId: node.id, beforeKey: node.children[0] ? nodeKey(node.children[0]) : null }
        : zone === 'before'
          ? { parentId, beforeKey: key }
          : { parentId, beforeKey: siblings[index + 1] ? nodeKey(siblings[index + 1]!) : null };
    if (dragKey === key || !canDrop(document, dragKey, target.parentId)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    if (drop?.key !== key || drop.zone !== zone) setDrop({ key, zone, target });
  };

  const onDrop = (event: DragEvent<HTMLElement>): void => {
    if (!dragKey || !drop) return;
    event.preventDefault();
    const { target } = drop;
    const key = dragKey;
    update((doc) => moveNode(doc, key, target));
    endDrag();
  };

  const renderNodes = (nodes: TreeNode[], parentId: string | null, depth: number) =>
    nodes.map((node) => {
      const key = nodeKey(node);
      const open = node.kind === 'group' && !collapsed.has(node.id);
      return (
        <li
          key={key}
          role="treeitem"
          aria-expanded={node.kind === 'group' ? open : undefined}
          aria-selected={key === selectedKey}
        >
          <TreeRow
            node={node}
            depth={depth}
            open={open}
            selected={key === selectedKey}
            dragging={dragKey === key}
            dropZone={drop?.key === key ? drop.zone : null}
            onToggle={() => node.kind === 'group' && toggle(node.id)}
            onDragStart={(event) => {
              startDrag(event, DRAG_TYPE, key);
              setDragKey(key);
            }}
            onDragEnd={endDrag}
            onDragOver={(event) => onRowDragOver(event, node, nodes, parentId)}
          />
          {node.kind === 'group' && open && node.children.length > 0 && (
            <ul role="group">{renderNodes(node.children, node.id, depth + 1)}</ul>
          )}
          {node.kind === 'group' && open && node.children.length === 0 && (
            <p
              className="py-1 text-[11px] text-muted-foreground/80 italic"
              style={{ paddingLeft: 40 + (depth + 1) * 14 }}
            >
              Empty group. Drag layers here.
            </p>
          )}
        </li>
      );
    });

  return (
    <ul
      role="tree"
      aria-label="Layers"
      onDragOver={(event) => {
        // Below the last row: the bottom of the map's root.
        if (!dragKey || !isDragOf(event, DRAG_TYPE)) return;
        event.preventDefault();
        const last = tree[tree.length - 1];
        if (last && drop?.key !== nodeKey(last))
          setDrop({ key: nodeKey(last), zone: 'after', target: { parentId: null, beforeKey: null } });
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrop(null);
      }}
      onDrop={onDrop}
      className="pb-6"
    >
      {renderNodes(tree, null, 0)}
    </ul>
  );
}

function TreeRow({
  node,
  depth,
  open,
  selected,
  dragging,
  dropZone,
  onToggle,
  onDragStart,
  onDragEnd,
  onDragOver,
}: {
  node: TreeNode;
  depth: number;
  open: boolean;
  selected: boolean;
  dragging: boolean;
  dropZone: DropZone | null;
  onToggle: () => void;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
  onDragOver: (event: DragEvent<HTMLElement>) => void;
}) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const issues = useIssues();
  const key = nodeKey(node);

  const layerIndex =
    node.kind === 'layer' ? (document.layers ?? []).findIndex((layer) => layer.id === node.id) : -1;
  const hasIssues =
    node.kind === 'layer'
      ? issues.some((issue) => issue.path[0] === 'layers' && issue.path[1] === layerIndex)
      : issues.some(
          (issue) =>
            issue.path[0] === 'layerGroups' &&
            (document.layerGroups ?? [])[issue.path[1] as number]?.id === node.id,
        );

  // Visibility of a group = whether any layer inside starts visible.
  const layerIds = collectLayerIds(node);
  const layers = (document.layers ?? []).filter((layer) => layerIds.includes(layer.id));
  const visible = layers.length === 0 ? true : layers.some((layer) => layer.visible ?? true);
  const title = node.kind === 'layer' ? node.layer.title : node.group.title;
  const Icon =
    node.kind === 'layer' ? SOURCE_ICONS[node.layer.source.type] : open ? FolderOpenIcon : FolderIcon;

  const remove = (): void => {
    if (
      node.kind === 'group' &&
      layerIds.length > 0 &&
      !window.confirm(`Remove “${title}” and the ${layerIds.length} layers inside it?`)
    )
      return;
    if (selected) closeInspector();
    update((doc) => (node.kind === 'layer' ? removeLayer(doc, node.id) : removeGroup(doc, node.id, false)));
    toast(`Removed “${title}”.`, { action: { label: 'Undo', onClick: () => useBuilder.getState().undo() } });
  };

  const setVisible = (): void =>
    update((doc) => layerIds.reduce((current, id) => updateLayer(current, id, { visible: !visible }), doc));

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
      event.preventDefault();
      update((doc) => shiftNode(doc, key, event.key === 'ArrowUp' ? -1 : 1));
    } else if (
      node.kind === 'group' &&
      ((event.key === 'ArrowLeft' && open) || (event.key === 'ArrowRight' && !open))
    ) {
      event.preventDefault();
      onToggle();
    }
  };

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      className={cn('group/row relative', dropLineClass(dropZone), dragging && 'opacity-40')}
    >
      <div
        className={cn(
          'flex h-8 items-center gap-1 rounded-md pr-1 transition-colors',
          selected ? 'bg-primary/10 text-primary' : 'hover:bg-accent',
          dropZone === 'inside' && 'bg-primary/10 ring-1 ring-primary ring-inset',
        )}
        style={{ paddingLeft: 2 + depth * 14 }}
      >
        <GripVerticalIcon
          aria-hidden
          className="size-3.5 shrink-0 cursor-grab text-muted-foreground/30 group-hover/row:text-muted-foreground"
        />
        {node.kind === 'group' ? (
          <button
            type="button"
            tabIndex={-1}
            aria-label={open ? `Collapse ${title}` : `Expand ${title}`}
            onClick={onToggle}
            className="flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
          >
            <ChevronRightIcon className={cn('size-3.5 transition-transform', open && 'rotate-90')} />
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        <button
          type="button"
          onClick={() => (node.kind === 'layer' ? openLayer(node.id) : openGroup(node.id))}
          onKeyDown={onKeyDown}
          aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
          title={title}
          className="flex min-w-0 flex-1 items-center gap-2 self-stretch rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <Icon
            className={cn(
              'size-4 shrink-0',
              node.kind === 'group' ? 'text-amber-500' : 'text-muted-foreground',
              selected && 'text-primary',
            )}
          />
          <span
            className={cn(
              'truncate text-[13px]',
              node.kind === 'group' && 'font-medium',
              !visible && 'text-muted-foreground',
            )}
          >
            {title}
          </span>
          {node.kind === 'group' && (
            <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
              {countLayers(node)}
            </span>
          )}
          {node.kind === 'layer' && node.layer.listed === false && (
            <span className="shrink-0 rounded bg-muted px-1 text-[10px] text-muted-foreground">
              not in legend
            </span>
          )}
          {hasIssues && (
            <span
              aria-label="Has problems to fix"
              className="size-1.5 shrink-0 rounded-full bg-destructive"
            />
          )}
        </button>
        <RowAction
          label={visible ? `Start ${title} hidden` : `Start ${title} visible`}
          tooltip={visible ? 'Visible when the app opens' : 'Hidden when the app opens'}
          pinned={!visible}
          disabled={layers.length === 0}
          onClick={setVisible}
        >
          {visible ? <EyeIcon /> : <EyeOffIcon />}
        </RowAction>
        <DeleteRowAction label={`Remove ${title}`} onDelete={remove} />
      </div>
    </div>
  );
}

function collectLayerIds(node: TreeNode): string[] {
  return node.kind === 'layer' ? [node.id] : node.children.flatMap(collectLayerIds);
}
