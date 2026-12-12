import type { AboutWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { SafeHtml } from '@/components/safe-html';
import type { WidgetProps } from '@/core/widgets/types';

export default function AboutWidget({ config }: WidgetProps<AboutWidgetConfig>) {
  return <SafeHtml html={config.content} />;
}
