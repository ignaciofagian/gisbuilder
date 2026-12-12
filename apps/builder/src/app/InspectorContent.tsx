import { BasemapInspector } from '~/basemaps/BasemapInspector';
import { GroupInspector } from '~/map/GroupInspector';
import { LayerInspector } from '~/map/LayerInspector';
import type { Selection } from '~/router';
import { WidgetInspector } from '~/widgets/WidgetInspector';

/**
 * The inspector for whatever the URL selects. Unknown ids (e.g. a removed item)
 * show nothing. Keyed by id so each item starts fresh (focus, local state).
 */
export function InspectorContent({ selection }: { selection: Selection }) {
  switch (selection.kind) {
    case 'widget':
      return <WidgetInspector key={selection.id} widgetId={selection.id} />;
    case 'layer':
      return <LayerInspector key={selection.id} layerId={selection.id} />;
    case 'group':
      return <GroupInspector key={selection.id} groupId={selection.id} />;
    case 'basemap':
      return <BasemapInspector key={selection.id} basemapId={selection.id} />;
  }
}
