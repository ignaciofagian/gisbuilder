import type { LegendSymbol } from '@ignaciofagian/gisbuilder-config';

const SIZE = 20;

/** Small preview of a legend symbol, at most `size` pixels wide and high. */
export function LegendSwatch({ symbol, size = 24 }: { symbol: LegendSymbol; size?: number }) {
  if (symbol.type === 'image') {
    return (
      <img
        src={symbol.url}
        alt=""
        width={symbol.width ?? SIZE}
        height={symbol.height ?? SIZE}
        style={{ maxWidth: size, maxHeight: size }}
        className="shrink-0 object-contain"
      />
    );
  }

  return (
    <svg
      width={Math.min(SIZE, size)}
      height={Math.min(SIZE, size)}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="shrink-0"
      aria-hidden="true"
    >
      {symbol.type === 'fill' && (
        <rect
          x={2}
          y={2}
          width={SIZE - 4}
          height={SIZE - 4}
          rx={2}
          fill={symbol.color}
          stroke={symbol.outlineColor ?? 'none'}
          strokeWidth={Math.min(symbol.outlineWidth ?? 1, 3)}
        />
      )}
      {symbol.type === 'line' && (
        <line
          x1={2}
          y1={SIZE / 2}
          x2={SIZE - 2}
          y2={SIZE / 2}
          stroke={symbol.color}
          strokeWidth={Math.min(Math.max(symbol.width, 1), 6)}
          strokeDasharray={symbol.dashArray?.join(' ')}
          strokeLinecap="round"
        />
      )}
      {symbol.type === 'circle' && (
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={Math.min(Math.max(symbol.radius, 2), SIZE / 2 - 1)}
          fill={symbol.color}
          stroke={symbol.outlineColor ?? 'none'}
          strokeWidth={Math.min(symbol.outlineWidth ?? 1, 3)}
        />
      )}
    </svg>
  );
}
