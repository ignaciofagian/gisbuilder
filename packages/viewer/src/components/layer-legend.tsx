import type { Legend } from '@ignaciofagian/gisbuilder-config';
import { LegendSwatch } from './legend-swatch';

export function LayerLegend({ legend }: { legend: Legend }) {
  if (legend.items.length === 0) return null;
  return (
    <div className="space-y-1">
      {legend.title && <p className="text-xs font-medium text-muted-foreground">{legend.title}</p>}
      <ul className="space-y-1">
        {legend.items.map((item, index) => (
          <li key={`${item.label}-${index}`} className="flex items-center gap-2 text-xs">
            <LegendSwatch symbol={item.symbol} />
            <span className="min-w-0 break-words">{item.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
