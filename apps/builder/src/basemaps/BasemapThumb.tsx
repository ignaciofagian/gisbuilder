import type { BasemapInput } from '@ignaciofagian/gisbuilder-config';
import { MapIcon } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { previewTile } from './presets';

/** A basemap's preview: its thumbnail, a tile of it, or a color swatch for vector styles. */
export function BasemapThumb({
  basemap,
  swatch,
  className,
}: {
  basemap: BasemapInput;
  swatch?: [string, string];
  className?: string;
}) {
  const src = previewTile(basemap);
  const [failed, setFailed] = useState(false);
  return (
    <span
      className={cn(
        'relative flex shrink-0 items-center justify-center overflow-hidden rounded border bg-muted text-muted-foreground',
        className,
      )}
      style={
        swatch && !src
          ? { background: `linear-gradient(135deg, ${swatch[0]} 45%, ${swatch[1]} 45%)` }
          : undefined
      }
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        !swatch && <MapIcon className="size-4" />
      )}
    </span>
  );
}
