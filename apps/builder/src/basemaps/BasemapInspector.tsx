import type { BasemapInput } from '@ignaciofagian/gisbuilder-config';
import { Trash2Icon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useIssues } from '~/app/issues';
import { Field, FieldError } from '~/components/form';
import { Inspector, InspectorSection } from '~/components/Inspector';
import { closeInspector } from '~/router';
import { useBuilder, useDocument } from '~/state/store';
import { issuesUnder } from '~/state/validation';
import { basemapUrl, removeBasemap, setDefaultBasemap, updateBasemap } from './basemap-ops';
import { BasemapThumb } from './BasemapThumb';

/** A basemap's settings: name, where its tiles or style come from, credits. */
export function BasemapInspector({ basemapId }: { basemapId: string }) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const basemaps = document.map.basemaps ?? [];
  const index = basemaps.findIndex((basemap) => basemap.id === basemapId);
  const issues = issuesUnder(useIssues(), ['map', 'basemaps', index]);
  const basemap = basemaps[index];
  if (!basemap) return null;

  const change = (patch: Partial<BasemapInput>, key?: string): void =>
    update((doc) => updateBasemap(doc, basemap.id, patch), key && `basemap.${basemap.id}.${key}`);
  const source = basemap.source;
  const isDefault = document.map.activeBasemapId === basemap.id;

  const setUrl = (url: string): void =>
    change(
      source.type === 'raster'
        ? { source: { ...source, tiles: [url] } } // one link replaces the provider's sub-domain list
        : { source: { ...source, url } },
      'url',
    );

  return (
    <Inspector
      icon={<BasemapThumb basemap={basemap} className="h-8 w-11" />}
      title={basemap.title}
      subtitle={source.type === 'raster' ? 'Tile basemap' : 'Vector style basemap'}
      footer={
        <Button
          variant="ghost"
          size="sm"
          disabled={basemaps.length === 1}
          title={basemaps.length === 1 ? 'An app needs at least one basemap' : undefined}
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => {
            closeInspector();
            update((doc) => removeBasemap(doc, basemap.id));
          }}
        >
          <Trash2Icon />
          Remove basemap
        </Button>
      }
    >
      <InspectorSection title="General">
        <Field label="Name" hint="Shown in the Basemaps widget.">
          {(id) => (
            <Input
              id={id}
              value={basemap.title}
              onChange={(event) => change({ title: event.target.value }, 'title')}
            />
          )}
        </Field>
        <Field label="Default basemap" hint="The one the app opens with." inline>
          {(id) => (
            <Switch
              id={id}
              checked={isDefault}
              disabled={isDefault}
              onCheckedChange={() => update((doc) => setDefaultBasemap(doc, basemap.id))}
            />
          )}
        </Field>
        <Field label="Thumbnail" hint="Optional image link for the Basemaps widget.">
          {(id) => (
            <Input
              id={id}
              placeholder="https://…/thumbnail.png"
              value={basemap.thumbnail ?? ''}
              onChange={(event) => change({ thumbnail: event.target.value || undefined }, 'thumbnail')}
              className="text-xs"
            />
          )}
        </Field>
      </InspectorSection>

      <InspectorSection title="Source">
        <Field
          label={source.type === 'raster' ? 'Tile link' : 'Style link'}
          hint={
            source.type === 'raster'
              ? 'With {z}, {x} and {y} placeholders.'
              : 'A MapLibre style.json or an ArcGIS vector tile style.'
          }
        >
          {(id) => (
            <Input
              id={id}
              value={basemapUrl(basemap)}
              onChange={(event) => setUrl(event.target.value)}
              className="font-mono text-[11px]"
            />
          )}
        </Field>
        {source.type === 'raster' && (
          <>
            <Field label="Credits" hint="Required by most providers; shown at the bottom of the map.">
              {(id) => (
                <Input
                  id={id}
                  placeholder="© Provider"
                  value={source.attribution ?? ''}
                  onChange={(event) =>
                    change(
                      { source: { ...source, attribution: event.target.value || undefined } },
                      'attribution',
                    )
                  }
                />
              )}
            </Field>
            <Field label="Most detailed zoom" hint="The deepest zoom the provider has tiles for.">
              {(id) => (
                <Input
                  id={id}
                  type="number"
                  min={0}
                  max={24}
                  placeholder="22"
                  value={source.maxZoom ?? ''}
                  onChange={(event) =>
                    change(
                      {
                        source: {
                          ...source,
                          maxZoom: event.target.value === '' ? undefined : Number(event.target.value),
                        },
                      },
                      'maxZoom',
                    )
                  }
                  className="h-8 w-24"
                />
              )}
            </Field>
          </>
        )}
        {issues.map((issue) => (
          <FieldError key={`${issue.path.join('.')}:${issue.message}`} message={issue.message} />
        ))}
      </InspectorSection>
    </Inspector>
  );
}
