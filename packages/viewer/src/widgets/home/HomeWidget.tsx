import type { HomeWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { HouseIcon } from 'lucide-react';
import { MapControlButton } from '@/components/map-control';
import { useMapController } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';

export default function HomeWidget({ instance }: WidgetProps<HomeWidgetConfig>) {
  const controller = useMapController();
  const { t } = useWidgetTranslation();
  return (
    <MapControlButton label={instance.title ?? t('title')} onClick={() => controller.goHome()}>
      <HouseIcon />
    </MapControlButton>
  );
}
