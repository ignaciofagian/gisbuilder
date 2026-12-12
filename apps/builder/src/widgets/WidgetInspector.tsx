import type { WidgetInstanceInput } from '@ignaciofagian/gisbuilder-config';
import { previewMessage } from '@ignaciofagian/gisbuilder-config/preview';
import { LoaderCircleIcon, Trash2Icon } from 'lucide-react';
import { Suspense, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { SettingsContext } from '@/core/widgets/settings';
import { WidgetError } from '@/core/widgets/WidgetHost';
import { useIssues } from '~/app/issues';
import { Field, FieldError } from '~/components/form';
import { Inspector, InspectorSection } from '~/components/Inspector';
import { usePreviewBridge } from '~/preview/bridge';
import { widgetRegistry } from '~/registries';
import { closeInspector } from '~/router';
import { useBuilder, useDocument } from '~/state/store';
import { issuesUnder } from '~/state/validation';
import {
  canPlaceIn,
  groupOf,
  moveWidgetToGroup,
  removeWidget,
  updateWidget,
  type WidgetGroup,
} from '~/state/widget-ops';
import { GenericSettingsForm } from './GenericSettingsForm';
import { GROUP_LABELS } from './groups';
import { WidgetBadgeIcon, widgetTitle } from './WidgetBadgeIcon';

const ALL_GROUPS = Object.keys(GROUP_LABELS) as WidgetGroup[];

/**
 * A widget's settings in the inspector, like WAB's widget configuration
 * window: the common options (title, where it goes) and the widget's own
 * settings page. Changes apply to the preview immediately; undo reverts them.
 */
export function WidgetInspector({ widgetId }: { widgetId: string }) {
  const document = useDocument();
  const widget = document.widgets?.find((candidate) => candidate.id === widgetId);
  return widget ? <SettingsBody key={widget.id} widget={widget} /> : null;
}

function SettingsBody({ widget }: { widget: WidgetInstanceInput }) {
  const document = useDocument();
  const update = useBuilder((state) => state.update);
  const bridge = usePreviewBridge();
  const allIssues = useIssues();
  const definition = widgetRegistry.get(widget.type);
  const index = document.widgets?.findIndex((candidate) => candidate.id === widget.id) ?? -1;
  const configIssues = issuesUnder(allIssues, ['widgets', index, 'config']);
  const otherIssues = issuesUnder(allIssues, ['widgets', index]).filter(
    (issue) => issue.path[0] !== 'config',
  );

  const context = useMemo<SettingsContext>(
    () => ({
      layers: document.layers ?? [],
      basemaps: (document.map.basemaps ?? []) as SettingsContext['basemaps'],
      app: document,
      getPreviewView: () => bridge.getView(),
    }),
    [document, bridge],
  );

  const change = (next: (current: WidgetInstanceInput) => WidgetInstanceInput, key?: string): void =>
    update((doc) => updateWidget(doc, widget.id, next), key && `widget.${widget.id}.${key}`);

  const group = groupOf(widget.placement);
  const groups = definition ? ALL_GROUPS.filter((candidate) => canPlaceIn(definition, candidate)) : [group];
  const canOpenOnStart = widget.placement.type === 'panel' || widget.placement.type === 'dock';
  const Settings = definition?.settings;
  const config = (widget.config ?? {}) as Record<string, unknown>;

  return (
    <Inspector
      icon={<WidgetBadgeIcon widget={widget} />}
      title={widgetTitle(widget)}
      subtitle={definition?.description ?? widget.type}
      footer={
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => {
            closeInspector();
            update((doc) => removeWidget(doc, widget.id));
          }}
        >
          <Trash2Icon />
          Remove widget
        </Button>
      }
    >
      {!definition && (
        <div className="p-4">
          <WidgetError message={`This app uses a widget type the builder does not know: "${widget.type}".`} />
        </div>
      )}
      <InspectorSection title="General">
        <Field label="Title" hint="Shown in tooltips and panel headers.">
          {(id) => (
            <Input
              id={id}
              value={widget.title ?? ''}
              placeholder={definition?.title}
              onChange={(event) =>
                change((current) => ({ ...current, title: event.target.value || undefined }), 'title')
              }
            />
          )}
        </Field>
        {groups.length > 1 && (
          <Field label="Position">
            {(id) => (
              <Select
                value={group}
                onValueChange={(next) =>
                  update((doc) => moveWidgetToGroup(doc, widget.id, next as WidgetGroup))
                }
              >
                <SelectTrigger id={id} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {groups.map((candidate) => (
                    <SelectItem key={candidate} value={candidate}>
                      {GROUP_LABELS[candidate]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        )}
        <Field label="Visible in the app" inline>
          {(id) => (
            <Switch
              id={id}
              checked={widget.enabled ?? true}
              onCheckedChange={(enabled) => change((current) => ({ ...current, enabled }))}
            />
          )}
        </Field>
        {canOpenOnStart && (
          <Field label="Open when the app starts" inline>
            {(id) => (
              <Switch
                id={id}
                checked={'openOnStart' in widget.placement ? (widget.placement.openOnStart ?? false) : false}
                onCheckedChange={(openOnStart) => {
                  change((current) => ({
                    ...current,
                    placement: { ...current.placement, openOnStart } as WidgetInstanceInput['placement'],
                  }));
                  if (openOnStart) bridge.send(previewMessage({ type: 'widget/open', widgetId: widget.id }));
                }}
              />
            )}
          </Field>
        )}
        {otherIssues.map((issue) => (
          <FieldError key={`${issue.path.join('.')}:${issue.message}`} message={issue.message} />
        ))}
      </InspectorSection>

      {definition && (
        <InspectorSection title="Settings">
          <Suspense
            fallback={
              <LoaderCircleIcon
                className="size-5 animate-spin text-muted-foreground"
                aria-label="Loading settings"
              />
            }
          >
            {Settings ? (
              <Settings
                value={config}
                onChange={(next) =>
                  change((current) => ({ ...current, config: next as Record<string, unknown> }), 'config')
                }
                issues={configIssues}
                context={context}
              />
            ) : (
              <GenericSettingsForm
                schema={definition.configSchema}
                value={config}
                onChange={(next) => change((current) => ({ ...current, config: next }), 'config')}
                issues={configIssues}
                context={context}
              />
            )}
          </Suspense>
        </InspectorSection>
      )}
    </Inspector>
  );
}
