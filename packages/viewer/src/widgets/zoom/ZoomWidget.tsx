import type { ZoomWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { CompassIcon, MinusIcon, PlusIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MapControlButton, MapControlGroup } from '@/components/map-control';
import { useMap } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';

export default function ZoomWidget({ config }: WidgetProps<ZoomWidgetConfig>) {
  const map = useMap();
  const { t } = useWidgetTranslation();
  const [bearing, setBearing] = useState(() => map.getBearing());

  useEffect(() => {
    if (!config.showCompass) return;
    const update = (): void => setBearing(map.getBearing());
    map.on('rotate', update);
    return () => {
      map.off('rotate', update);
    };
  }, [map, config.showCompass]);

  return (
    <MapControlGroup>
      <MapControlButton grouped label={t('zoomIn')} onClick={() => map.zoomIn()}>
        <PlusIcon />
      </MapControlButton>
      <MapControlButton grouped label={t('zoomOut')} onClick={() => map.zoomOut()}>
        <MinusIcon />
      </MapControlButton>
      {config.showCompass && (
        <MapControlButton grouped label={t('resetNorth')} onClick={() => map.resetNorthPitch()}>
          <CompassIcon style={{ transform: `rotate(${-bearing - 45}deg)` }} />
        </MapControlButton>
      )}
    </MapControlGroup>
  );
}
