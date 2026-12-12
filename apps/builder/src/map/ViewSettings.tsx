import { previewMessage } from '@ignaciofagian/gisbuilder-config/preview';
import { CrosshairIcon, RotateCcwIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/lib/async';
import { useIssues } from '~/app/issues';
import { Field, FieldError, Section } from '~/components/form';
import { usePreviewBridge } from '~/preview/bridge';
import { useBuilder, useDocument } from '~/state/store';

const round = (value: number, digits: number): number => Number(value.toFixed(digits));

function describeView(view: ReturnType<typeof useDocument>['map']['initialView']): string {
  if (view.bounds) return `Fits the area ${view.bounds.map((value) => round(value, 3)).join(', ')}`;
  if (view.center && view.zoom !== undefined) {
    return `Centered on ${round(view.center[1], 4)}, ${round(view.center[0], 4)} at zoom ${round(view.zoom, 1)}`;
  }
  return 'Not set';
}

/** Where the map opens and how far people can zoom. */
export function ViewSettings() {
  const { map } = useDocument();
  const update = useBuilder((state) => state.update);
  const bridge = usePreviewBridge();
  const [capturing, setCapturing] = useState(false);
  const viewIssues = useIssues().filter(
    (issue) =>
      issue.path[0] === 'map' &&
      issue.path[1] !== 'basemaps' &&
      issue.path[1] !== 'activeBasemapId' &&
      issue.path[1] !== 'webMap',
  );

  const useCurrentView = async (): Promise<void> => {
    setCapturing(true);
    try {
      const view = await bridge.getView();
      update((doc) => ({
        ...doc,
        map: {
          ...doc.map,
          initialView: {
            center: [round(view.center[0], 6), round(view.center[1], 6)],
            zoom: round(view.zoom, 2),
            bearing: round(view.bearing, 1),
            pitch: round(view.pitch, 1),
          },
        },
      }));
      toast.success('The app will now open on this view.');
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setCapturing(false);
    }
  };

  const setZoomLimit = (key: 'minZoom' | 'maxZoom', text: string): void =>
    update((doc) => {
      const next = { ...doc.map };
      if (text === '') delete next[key];
      else next[key] = Number(text);
      return { ...doc, map: next };
    }, `map.${key}`);

  return (
    <Section title="Starting view" description="Pan the preview to the place you want, then save it.">
      <div className="flex items-center gap-2 rounded-md border bg-muted/40 px-2.5 py-2 text-xs">
        <span className="min-w-0 flex-1 truncate" title={describeView(map.initialView)}>
          {describeView(map.initialView)}
        </span>
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label="Go to the starting view"
          title="Go to the starting view"
          onClick={() => bridge.send(previewMessage({ type: 'view/reset' }))}
        >
          <RotateCcwIcon />
        </Button>
      </div>
      <Button
        size="sm"
        variant="outline"
        className="w-full"
        onClick={() => void useCurrentView()}
        disabled={capturing}
      >
        <CrosshairIcon />
        Use the current preview view
      </Button>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Min. zoom" hint="0 = whole world">
          {(id) => (
            <Input
              id={id}
              type="number"
              min={0}
              max={24}
              placeholder="None"
              value={map.minZoom ?? ''}
              onChange={(event) => setZoomLimit('minZoom', event.target.value)}
              className="h-8"
            />
          )}
        </Field>
        <Field label="Max. zoom" hint="22 = street level">
          {(id) => (
            <Input
              id={id}
              type="number"
              min={0}
              max={24}
              placeholder="None"
              value={map.maxZoom ?? ''}
              onChange={(event) => setZoomLimit('maxZoom', event.target.value)}
              className="h-8"
            />
          )}
        </Field>
      </div>
      {viewIssues.map((issue) => (
        <FieldError key={`${issue.path.join('.')}:${issue.message}`} message={issue.message} />
      ))}
    </Section>
  );
}
