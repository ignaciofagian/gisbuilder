import type { LayerInput } from '@ignaciofagian/gisbuilder-config';
import { Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { useIssues } from '~/app/issues';
import { Field, FieldError } from '~/components/form';
import { Inspector, InspectorSection } from '~/components/Inspector';
import { closeInspector } from '~/router';
import { groupOptions, moveNode, removeLayer, updateLayer } from '~/state/layer-ops';
import { useBuilder, useDocument } from '~/state/store';
import { describePath, issuesUnder } from '~/state/validation';
import { describeSource } from './layer-sources';
import { SOURCE_ICONS } from './source-icons';
import { StyleEditor } from './StyleEditor';

const ROOT = '__root__';

/** A layer's settings: name, group, how it starts, zoom range; the source is shown read-only. */
export function LayerInspector({ layerId }: { layerId: string }) {
  const document = useDocument();
  const index = (document.layers ?? []).findIndex((layer) => layer.id === layerId);
  const layer = document.layers?.[index];
  const issues = issuesUnder(useIssues(), ['layers', index]);
  const update = useBuilder((state) => state.update);
  if (!layer) return null;

  const change = (patch: Partial<LayerInput>, key?: string): void =>
    update((doc) => updateLayer(doc, layer.id, patch), key && `layer.${layer.id}.${key}`);
  const Icon = SOURCE_ICONS[layer.source.type];
  const source = layer.source;
  const url =
    'url' in source
      ? source.url
      : 'styleUrl' in source
        ? source.styleUrl
        : 'tiles' in source
          ? source.tiles[0]
          : typeof source.data === 'string'
            ? source.data
            : 'Inline data';
  const groups = groupOptions(document);
  const opacity = layer.opacity ?? 1;

  const setZoom = (key: 'minZoom' | 'maxZoom', text: string): void =>
    update(
      (doc) => updateLayer(doc, layer.id, { [key]: text === '' ? undefined : Number(text) }),
      `layer.${layer.id}.${key}`,
    );

  return (
    <Inspector
      icon={
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          <Icon className="size-4" />
        </span>
      }
      title={layer.title}
      subtitle={describeSource(layer.source)}
      footer={
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => {
            closeInspector();
            update((doc) => removeLayer(doc, layer.id));
          }}
        >
          <Trash2Icon />
          Remove layer
        </Button>
      }
    >
      <InspectorSection title="General">
        <Field
          label="Name"
          hint="As it appears in the legend and the layer list."
          error={issues.find((issue) => issue.path[0] === 'title')?.message}
        >
          {(id) => (
            <Input
              id={id}
              value={layer.title}
              onChange={(event) => change({ title: event.target.value }, 'title')}
            />
          )}
        </Field>
        {groups.length > 0 && (
          <Field label="Group">
            {(id) => (
              <Select
                value={layer.groupId ?? ROOT}
                onValueChange={(value) =>
                  update((doc) =>
                    moveNode(doc, `layer:${layer.id}`, {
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
                  <SelectItem value={ROOT}>No group</SelectItem>
                  {groups.map((group) => (
                    <SelectItem key={group.id} value={group.id}>
                      <span style={{ paddingLeft: group.depth * 12 }}>{group.title}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        )}
        <Field label="Visible when the app opens" inline>
          {(id) => (
            <Switch
              id={id}
              checked={layer.visible ?? true}
              onCheckedChange={(visible) => change({ visible })}
            />
          )}
        </Field>
        <Field label="Show in the legend and layer list" inline>
          {(id) => (
            <Switch id={id} checked={layer.listed ?? true} onCheckedChange={(listed) => change({ listed })} />
          )}
        </Field>
      </InspectorSection>

      <InspectorSection title="Display">
        <Field label={`Opacity · ${Math.round(opacity * 100)}%`}>
          {(id) => (
            <Slider
              id={id}
              min={0}
              max={1}
              step={0.05}
              value={[opacity]}
              onValueChange={([value]) => change({ opacity: value }, 'opacity')}
            />
          )}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Visible from zoom">
            {(id) => (
              <Input
                id={id}
                type="number"
                min={0}
                max={24}
                placeholder="Any"
                value={layer.minZoom ?? ''}
                onChange={(event) => setZoom('minZoom', event.target.value)}
                className="h-8"
              />
            )}
          </Field>
          <Field label="Up to zoom">
            {(id) => (
              <Input
                id={id}
                type="number"
                min={0}
                max={24}
                placeholder="Any"
                value={layer.maxZoom ?? ''}
                onChange={(event) => setZoom('maxZoom', event.target.value)}
                className="h-8"
              />
            )}
          </Field>
        </div>
        <Field label="Attribution" hint="Credit shown at the bottom of the map.">
          {(id) => (
            <Input
              id={id}
              placeholder="© Data provider"
              value={layer.attribution ?? ''}
              onChange={(event) => change({ attribution: event.target.value || undefined }, 'attribution')}
            />
          )}
        </Field>
      </InspectorSection>

      {(source.type === 'geojson' || source.type === 'arcgis-feature') && (
        <InspectorSection title="Style">
          <StyleEditor style={layer.style ?? []} onChange={(style, key) => change({ style }, key)} />
        </InspectorSection>
      )}

      <InspectorSection title="Source">
        <p className="break-all rounded-md bg-muted/50 px-2.5 py-2 font-mono text-[11px] text-muted-foreground">
          {url}
        </p>
      </InspectorSection>

      {issues.length > 0 && (
        <InspectorSection title="To fix">
          {issues.map((issue) => (
            <FieldError
              key={`${issue.path.join('.')}:${issue.message}`}
              message={`${describePath(issue.path)}: ${issue.message}`}
            />
          ))}
        </InspectorSection>
      )}
    </Inspector>
  );
}
