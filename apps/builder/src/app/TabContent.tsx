import { ConstructionIcon } from 'lucide-react';
import { EmptyState, TabHeader } from '~/components/form';
import { BasemapsSection } from '~/basemaps/BasemapsSection';
import { MapSection } from '~/map/MapSection';
import type { Section, Selection } from '~/router';
import { AttributesTab } from '~/tabs/AttributesTab';
import { ThemeTab } from '~/tabs/ThemeTab';
import { WidgetsTab } from '~/tabs/WidgetsTab';
import { TABS } from './NavRail';

function ComingSoon({ title }: { title: string }) {
  return (
    <>
      <TabHeader title={title} description="This section is being built." />
      <div className="p-4">
        <EmptyState
          icon={<ConstructionIcon />}
          title="Coming soon"
          description="For now you can edit this part directly in app.json."
        />
      </div>
    </>
  );
}

/** The left column: the current section's lists and settings. */
export function TabContent({ section, selection }: { section: Section; selection?: Selection }) {
  const content = (() => {
    switch (section) {
      case 'map':
        return <MapSection selection={selection} />;
      case 'basemaps':
        return <BasemapsSection selectedId={selection?.kind === 'basemap' ? selection.id : undefined} />;
      case 'widgets':
        return <WidgetsTab selectedId={selection?.kind === 'widget' ? selection.id : undefined} />;
      case 'theme':
        return <ThemeTab />;
      case 'app-info':
        return <AttributesTab />;
      default:
        return <ComingSoon title={TABS.find((candidate) => candidate.id === section)?.label ?? ''} />;
    }
  })();
  return <div className="min-h-0 flex-1 overflow-y-auto">{content}</div>;
}
