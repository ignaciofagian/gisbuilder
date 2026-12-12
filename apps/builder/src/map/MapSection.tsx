import { FolderPlusIcon, GlobeIcon, Link2OffIcon, LinkIcon, PlusIcon, RefreshCwIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useCapabilities } from '~/capabilities';
import { EmptyState, Section, TabHeader } from '~/components/form';
import { openGroup, type Selection } from '~/router';
import { addGroup } from '~/state/layer-ops';
import { useBuilder, useDocument } from '~/state/store';
import { unlinkWebMap } from '~/state/webmap-ops';
import { AddLayerDialog } from './AddLayerDialog';
import { ImportWebMapDialog } from './ImportWebMapDialog';
import { LayerTree } from './LayerTree';
import { ViewSettings } from './ViewSettings';

/**
 * The map: its layers (from an ArcGIS web map, added by hand, or both) in
 * groups and sub-groups, and where it opens. WAB's Map tab plus the layer
 * management WAB left to ArcGIS Online.
 */
export function MapSection({ selection }: { selection?: Selection }) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const webMap = document.map.webMap;
  const { webMapImport } = useCapabilities();
  const layerCount = (document.layers ?? []).length;

  // New things go in the selected group, if one is open in the inspector.
  const targetGroup = selection?.kind === 'group' ? selection.id : null;

  const newGroup = (): void => {
    let id = '';
    update((doc) => {
      const [next, groupId] = addGroup(doc, 'New group', targetGroup);
      id = groupId;
      return next;
    });
    openGroup(id);
  };

  return (
    <>
      <TabHeader title="Map" description="The layers people see, and where the map opens." />

      {(webMap || webMapImport) && (
        <div className="border-b px-4 py-3">
          {webMap ? (
            <div className="flex items-center gap-2.5 rounded-lg border bg-muted/30 p-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-sky-500/10 text-sky-600">
                <LinkIcon className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium" title={webMap.title}>
                  {webMap.title ?? 'ArcGIS web map'}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  Linked web map
                  {webMap.importedAt && ` · imported ${new Date(webMap.importedAt).toLocaleDateString()}`}
                </p>
              </div>
              {webMapImport && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="Import it again"
                      onClick={() => setImporting(true)}
                    >
                      <RefreshCwIcon />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Import it again</TooltipContent>
                </Tooltip>
              )}
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label="Unlink the web map"
                    onClick={() => {
                      update(unlinkWebMap);
                      toast('The web map was unlinked. Its layers stay in your map.');
                    }}
                  >
                    <Link2OffIcon />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Unlink (keeps the layers)</TooltipContent>
              </Tooltip>
            </div>
          ) : webMapImport ? (
            <button
              type="button"
              onClick={() => setImporting(true)}
              className="flex w-full items-center gap-2.5 rounded-lg border border-dashed p-2 text-left transition-colors hover:border-primary/50 hover:bg-primary/5"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <GlobeIcon className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">Start from an ArcGIS web map</span>
                <span className="block text-[11px] text-muted-foreground">
                  Optional. Bring its layers in, then edit them here.
                </span>
              </span>
            </button>
          ) : null}
        </div>
      )}

      <Section
        title={`Layers${layerCount > 0 ? ` · ${layerCount}` : ''}`}
        actions={
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon-xs" aria-label="New group" onClick={newGroup}>
                  <FolderPlusIcon />
                </Button>
              </TooltipTrigger>
              <TooltipContent>New group{targetGroup ? ' inside the selected group' : ''}</TooltipContent>
            </Tooltip>
            <Button variant="ghost" size="xs" onClick={() => setAdding(true)}>
              <PlusIcon />
              Layer
            </Button>
          </>
        }
      >
        {layerCount === 0 && (document.layerGroups ?? []).length === 0 ? (
          <div>
            <EmptyState
              icon={<PlusIcon />}
              title="No layers yet"
              description={
                webMapImport
                  ? 'Add a map service or a data file by its link, or start from an ArcGIS web map.'
                  : 'Add a map service or a data file by its link.'
              }
              action={
                <Button size="sm" onClick={() => setAdding(true)}>
                  <PlusIcon />
                  Add a layer
                </Button>
              }
            />
          </div>
        ) : (
          <div className="-mx-2.5">
            <LayerTree selection={selection} />
          </div>
        )}
      </Section>

      <ViewSettings />

      <AddLayerDialog open={adding} parentId={targetGroup} onClose={() => setAdding(false)} />
      {importing && <ImportWebMapDialog open linked={webMap} onClose={() => setImporting(false)} />}
    </>
  );
}
