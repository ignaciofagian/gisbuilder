import type { BasemapGalleryWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { CheckIcon, MapIcon } from 'lucide-react';
import { useAppConfig, useViewerStore } from '@/core/context';
import type { WidgetProps } from '@/core/widgets/types';
import { cn } from '@/lib/utils';

export default function BasemapGalleryWidget({ config }: WidgetProps<BasemapGalleryWidgetConfig>) {
  const { map } = useAppConfig();
  const activeBasemapId = useViewerStore((state) => state.activeBasemapId);
  const setActiveBasemap = useViewerStore((state) => state.setActiveBasemap);
  const basemaps = config.basemapIds
    ? map.basemaps.filter((basemap) => config.basemapIds!.includes(basemap.id))
    : map.basemaps;

  return (
    <ul className="grid grid-cols-2 gap-3">
      {basemaps.map((basemap) => {
        const active = basemap.id === activeBasemapId;
        return (
          <li key={basemap.id}>
            <button
              type="button"
              aria-pressed={active}
              onClick={() => setActiveBasemap(basemap.id)}
              className={cn(
                'group relative w-full overflow-hidden rounded-md border text-left transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                active ? 'border-primary ring-2 ring-primary' : 'hover:border-foreground/30',
              )}
            >
              {basemap.thumbnail ? (
                <img
                  src={basemap.thumbnail}
                  alt=""
                  className="aspect-[4/3] w-full object-cover"
                  loading="lazy"
                />
              ) : (
                <span className="flex aspect-[4/3] w-full items-center justify-center bg-muted text-muted-foreground">
                  <MapIcon className="size-6" />
                </span>
              )}
              <span className="block truncate px-2 py-1.5 text-xs font-medium">{basemap.title}</span>
              {active && (
                <span className="absolute top-1.5 right-1.5 rounded-full bg-primary p-0.5 text-primary-foreground">
                  <CheckIcon className="size-3" />
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
