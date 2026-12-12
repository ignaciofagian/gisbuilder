import { FolderIcon, FolderMinusIcon, FolderPlusIcon, Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Field } from '~/components/form';
import { Inspector, InspectorSection } from '~/components/Inspector';
import { closeInspector, openGroup } from '~/router';
import {
  addGroup,
  buildTree,
  countLayers,
  findNode,
  groupAndDescendants,
  groupOptions,
  moveNode,
  removeGroup,
  updateGroup,
} from '~/state/layer-ops';
import { useBuilder, useDocument } from '~/state/store';

const ROOT = '__root__';

/** A layer group: name, parent group, whether the legend opens it expanded. */
export function GroupInspector({ groupId }: { groupId: string }) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const group = document.layerGroups?.find((candidate) => candidate.id === groupId);
  if (!group) return null;

  const node = findNode(buildTree(document.layers ?? [], document.layerGroups ?? []), `group:${group.id}`);
  const layerCount = node ? countLayers(node) : 0;
  // A group cannot go inside itself or one of its sub-groups.
  const excluded = groupAndDescendants(document.layerGroups ?? [], group.id);
  const parents = groupOptions(document).filter((option) => !excluded.has(option.id));

  return (
    <Inspector
      icon={
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-amber-500/10 text-amber-600">
          <FolderIcon className="size-4" />
        </span>
      }
      title={group.title}
      subtitle={`Group · ${layerCount} layer${layerCount === 1 ? '' : 's'}`}
      footer={
        <>
          <Button
            variant="ghost"
            size="sm"
            title="Remove the group; its layers stay, one level up"
            onClick={() => {
              closeInspector();
              update((doc) => removeGroup(doc, group.id, true));
            }}
          >
            <FolderMinusIcon />
            Ungroup
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => {
              if (
                layerCount > 0 &&
                !window.confirm(`Remove “${group.title}” and the ${layerCount} layers inside it?`)
              )
                return;
              closeInspector();
              update((doc) => removeGroup(doc, group.id, false));
            }}
          >
            <Trash2Icon />
            Remove
          </Button>
        </>
      }
    >
      <InspectorSection>
        <Field label="Name">
          {(id) => (
            <Input
              id={id}
              autoFocus={group.title === 'New group'}
              onFocus={(event) => group.title === 'New group' && event.currentTarget.select()}
              value={group.title}
              onChange={(event) =>
                update(
                  (doc) => updateGroup(doc, group.id, { title: event.target.value }),
                  `group.${group.id}.title`,
                )
              }
            />
          )}
        </Field>
        <Field label="Inside" hint="Put groups inside other groups to build levels.">
          {(id) => (
            <Select
              value={group.parentId ?? ROOT}
              onValueChange={(value) =>
                update((doc) =>
                  moveNode(doc, `group:${group.id}`, {
                    parentId: value === ROOT ? null : value,
                    beforeKey: null,
                  }),
                )
              }
            >
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ROOT}>Top level</SelectItem>
                {parents.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    <span style={{ paddingLeft: option.depth * 12 }}>{option.title}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field
          label="Expanded in the legend"
          hint="Whether the layer list shows its contents when the app opens."
          inline
        >
          {(id) => (
            <Switch
              id={id}
              checked={group.expanded ?? true}
              onCheckedChange={(expanded) => update((doc) => updateGroup(doc, group.id, { expanded }))}
            />
          )}
        </Field>
        <Button
          variant="outline"
          size="sm"
          className="w-full"
          onClick={() => {
            let id = '';
            update((doc) => {
              const [next, subId] = addGroup(doc, 'New group', group.id);
              id = subId;
              return next;
            });
            openGroup(id);
          }}
        >
          <FolderPlusIcon />
          Add a sub-group
        </Button>
      </InspectorSection>
    </Inspector>
  );
}
