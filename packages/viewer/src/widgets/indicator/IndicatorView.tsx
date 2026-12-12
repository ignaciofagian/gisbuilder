import type { IndicatorStyle } from '@ignaciofagian/gisbuilder-config';
import { scaleRatio } from './indicator-data';

interface IndicatorViewProps {
  style: IndicatorStyle;
  value: number;
  /** The value, formatted. */
  text: string;
  min: number;
  max: number | undefined;
  /** Scale ends, formatted. */
  minText: string;
  maxText: string;
  color: string;
}

/** Arc from 180° (left) to 180° − 180·ratio, on a circle of radius `r` centered at (50, 50). */
function arcPath(ratio: number, r: number): string {
  const angle = Math.PI * (1 - ratio);
  const x = 50 + r * Math.cos(angle);
  const y = 50 - r * Math.sin(angle);
  return `M ${50 - r} 50 A ${r} ${r} 0 0 1 ${x.toFixed(3)} ${y.toFixed(3)}`;
}

/** A half-circle gauge with the value inside the arc, as in WAB. */
function Gauge({ ratio, color, text }: { ratio: number; color: string; text: string }) {
  return (
    <div className="relative w-full">
      <svg viewBox="0 0 100 52" className="block h-auto w-full" aria-hidden>
        <path d={arcPath(1, 40)} fill="none" stroke="var(--muted)" strokeWidth={14} />
        {ratio > 0 && <path d={arcPath(ratio, 40)} fill="none" stroke={color} strokeWidth={14} />}
      </svg>
      <p className="absolute inset-x-0 bottom-0 text-base font-semibold tabular-nums" style={{ color }}>
        {text}
      </p>
    </div>
  );
}

function Bar({ ratio, color, label }: { ratio: number; color: string; label: string }) {
  return (
    <div
      className="h-4 w-full overflow-hidden rounded-sm bg-muted"
      role="meter"
      aria-label={label}
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full" style={{ width: `${ratio * 100}%`, backgroundColor: color }} />
    </div>
  );
}

/** The value as a big number, or on a gauge or a bar between `min` and `max`. */
export function IndicatorView({ style, value, text, min, max, minText, maxText, color }: IndicatorViewProps) {
  const number = (
    <p
      className={
        style === 'number' ? 'text-4xl font-semibold tabular-nums' : 'text-xl font-semibold tabular-nums'
      }
      style={{ color }}
    >
      {text}
    </p>
  );
  if (style === 'number' || max === undefined) return number;

  const ratio = scaleRatio(value, min, max);
  const range = (
    <div className="flex w-full justify-between text-[11px] text-muted-foreground tabular-nums">
      <span>{minText}</span>
      <span>{maxText}</span>
    </div>
  );
  if (style === 'gauge') {
    return (
      <div className="mx-auto flex w-full max-w-36 flex-col items-center gap-0.5">
        <Gauge ratio={ratio} color={color} text={text} />
        {range}
      </div>
    );
  }
  return (
    <div className="flex w-full flex-col items-center gap-1.5">
      {number}
      <Bar ratio={ratio} color={color} label={text} />
      {range}
    </div>
  );
}
