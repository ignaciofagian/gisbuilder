import type { ChartType } from '@ignaciofagian/gisbuilder-config';
import type { ChartData } from './chart-data';

/** Categorical palette after the theme's primary color; colorblind-friendly (Tableau 10). */
export const CHART_PALETTE = [
  'var(--primary)',
  '#f28e2b',
  '#59a14f',
  '#e15759',
  '#76b7b2',
  '#edc948',
  '#b07aa1',
  '#ff9da7',
  '#9c755f',
  '#bab0ac',
];

const WIDTH = 320;
const AXIS_COLOR = 'var(--border)';
const TEXT_COLOR = 'var(--muted-foreground)';

export interface ChartViewProps {
  data: ChartData;
  type: ChartType;
  colors: readonly string[];
  /** Series names, aligned with `data.series`. */
  seriesNames: readonly string[];
  showValues: boolean;
  locale: string;
  /** Label of entries with no value in the label or category field. */
  emptyLabel: string;
}

/** Upper bound of the axis: a round number at or above `value`. */
export function niceCeiling(value: number): number {
  if (!(value > 0)) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const fraction = value / magnitude;
  const nice = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((step) => fraction <= step + 1e-9) ?? 10;
  return nice * magnitude;
}

/** Axis range covering every value and zero. Whole numbers (counts) get whole-number ticks. */
export function valueDomain(data: ChartData): [number, number] {
  const values = data.series.flatMap((series) =>
    series.values.filter((value): value is number => value !== null),
  );
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const whole = values.every((value) => Number.isInteger(value));
  // Four intervals between ticks: a whole-number axis needs a multiple of 4.
  const round = (bound: number): number => (whole && bound < 100 ? Math.ceil(bound / 4) * 4 : bound);
  return [min < 0 ? -round(niceCeiling(-min)) : 0, max > 0 ? round(niceCeiling(max)) : min < 0 ? 0 : 1];
}

function shorten(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

function numberFormats(locale: string) {
  const compact = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
  const full = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  return { axis: (value: number) => compact.format(value), value: (value: number) => full.format(value) };
}

function Legend({ items }: { items: readonly { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      {items.map((item, index) => (
        <li key={`${index}:${item.label}`} className="flex min-w-0 items-center gap-1.5">
          <span className="size-2.5 shrink-0 rounded-sm" style={{ background: item.color }} />
          <span className="truncate">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

function PieChart({ data, colors, showValues, locale, emptyLabel }: ChartViewProps) {
  const format = numberFormats(locale);
  const values = (data.series[0]?.values ?? []).map((value) => Math.max(0, value ?? 0));
  const total = values.reduce((sum, value) => sum + value, 0);
  const radius = 80;
  const center = { x: WIDTH / 2, y: radius + 8 };
  const labels = data.labels.map((label) => label || emptyLabel);
  const color = (index: number): string => colors[index % colors.length]!;

  // Each slice starts where the ones before it end, from twelve o'clock.
  const sweeps = values.map((value) => (total > 0 ? (value / total) * Math.PI * 2 : 0));
  const slices = values.map((value, index) => {
    const start = -Math.PI / 2 + sweeps.slice(0, index).reduce((sum, sweep) => sum + sweep, 0);
    const sweep = sweeps[index]!;
    return { index, value, start, end: start + sweep, sweep };
  });

  const point = (theta: number, r = radius) => ({
    x: center.x + r * Math.cos(theta),
    y: center.y + r * Math.sin(theta),
  });

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${WIDTH} ${radius * 2 + 16}`} className="w-full" role="img">
        {slices.map((slice) => {
          if (slice.sweep <= 0) return null;
          const title = `${labels[slice.index]}: ${format.value(slice.value)} (${Math.round((slice.value / total) * 100)}%)`;
          if (slice.sweep >= Math.PI * 2 - 1e-9) {
            return (
              <circle key={slice.index} cx={center.x} cy={center.y} r={radius} fill={color(slice.index)}>
                <title>{title}</title>
              </circle>
            );
          }
          const from = point(slice.start);
          const to = point(slice.end);
          const large = slice.sweep > Math.PI ? 1 : 0;
          return (
            <path
              key={slice.index}
              d={`M${center.x},${center.y} L${from.x},${from.y} A${radius},${radius} 0 ${large} 1 ${to.x},${to.y} Z`}
              fill={color(slice.index)}
              stroke="var(--background)"
              strokeWidth={1}
            >
              <title>{title}</title>
            </path>
          );
        })}
        {showValues &&
          slices.map((slice) => {
            if (slice.sweep < 0.25) return null;
            const at = point(slice.start + slice.sweep / 2, radius * 0.65);
            return (
              <text
                key={`value-${slice.index}`}
                x={at.x}
                y={at.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={10}
                fill="#fff"
                style={{ paintOrder: 'stroke', stroke: 'rgb(0 0 0 / 0.35)', strokeWidth: 2 }}
              >
                {format.axis(slice.value)}
              </text>
            );
          })}
      </svg>
      <Legend items={labels.map((label, index) => ({ label, color: color(index) }))} />
    </div>
  );
}

function BarChart({ data, colors, seriesNames, showValues, locale, emptyLabel }: ChartViewProps) {
  const format = numberFormats(locale);
  const [low, high] = valueDomain(data);
  const seriesCount = Math.max(1, data.series.length);
  const barHeight = seriesCount > 1 ? 8 : 14;
  const rowHeight = barHeight * seriesCount + 8;
  const margin = { top: 4, right: showValues ? 36 : 12, bottom: 18, left: 104 };
  const plotWidth = WIDTH - margin.left - margin.right;
  const height = margin.top + rowHeight * data.labels.length + margin.bottom;
  const x = (value: number) => margin.left + ((value - low) / (high - low)) * plotWidth;
  const ticks = [0, 1, 2, 3, 4].map((step) => low + ((high - low) * step) / 4);

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${WIDTH} ${height}`} className="w-full" role="img">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={x(tick)} x2={x(tick)} y1={margin.top} y2={height - margin.bottom} stroke={AXIS_COLOR} />
            <text x={x(tick)} y={height - 4} textAnchor="middle" fontSize={9} fill={TEXT_COLOR}>
              {format.axis(tick)}
            </text>
          </g>
        ))}
        {data.labels.map((rawLabel, row) => {
          const label = rawLabel || emptyLabel;
          const top = margin.top + row * rowHeight + 4;
          return (
            <g key={`${row}:${label}`}>
              <text
                x={margin.left - 6}
                y={top + (barHeight * seriesCount) / 2}
                textAnchor="end"
                dominantBaseline="middle"
                fontSize={10}
                fill="currentColor"
              >
                <title>{label}</title>
                {shorten(label, 18)}
              </text>
              {data.series.map((series, index) => {
                const value = series.values[row];
                if (value === null || value === undefined) return null;
                const from = x(Math.min(0, value));
                const to = x(Math.max(0, value));
                return (
                  <g key={series.field}>
                    <rect
                      x={from}
                      y={top + index * barHeight}
                      width={Math.max(1, to - from)}
                      height={barHeight - 1}
                      rx={2}
                      fill={colors[index % colors.length]}
                    >
                      <title>{`${label} · ${seriesNames[index]}: ${format.value(value)}`}</title>
                    </rect>
                    {showValues && (
                      <text
                        x={to + 3}
                        y={top + index * barHeight + barHeight / 2}
                        dominantBaseline="middle"
                        fontSize={9}
                        fill={TEXT_COLOR}
                      >
                        {format.axis(value)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      {data.series.length > 1 && (
        <Legend
          items={seriesNames.map((label, index) => ({ label, color: colors[index % colors.length]! }))}
        />
      )}
    </div>
  );
}

/** Smallest gap between two axis labels, in chart units (about the height of a line of text). */
const MIN_LABEL_GAP = 12;

/**
 * Every how many entries an axis label is drawn, so long series (a curve of
 * hundreds of days) show readable, evenly spaced labels instead of a blur.
 */
export function labelStride(count: number, plotWidth: number): number {
  if (count <= 0) return 1;
  return Math.max(1, Math.ceil(MIN_LABEL_GAP / (plotWidth / count)));
}

/** Column and line charts: entries along the horizontal axis, values up. */
function VerticalChart({ data, type, colors, seriesNames, showValues, locale, emptyLabel }: ChartViewProps) {
  const format = numberFormats(locale);
  const [low, high] = valueDomain(data);
  const count = Math.max(1, data.labels.length);
  const longest = Math.max(0, ...data.labels.map((label) => (label || emptyLabel).length));
  const rotate = count > 6 || longest * count > 48;
  const margin = { top: showValues ? 14 : 8, right: 8, bottom: rotate ? 56 : 22, left: 36 };
  const height = 200 + (rotate ? 34 : 0);
  const plotWidth = WIDTH - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const band = plotWidth / count;
  const y = (value: number) => margin.top + (1 - (value - low) / (high - low)) * plotHeight;
  const ticks = [0, 1, 2, 3, 4].map((step) => low + ((high - low) * step) / 4);
  const seriesCount = Math.max(1, data.series.length);
  const barWidth = Math.min(28, (band * 0.75) / seriesCount);
  const center = (index: number) => margin.left + band * index + band / 2;
  const stride = labelStride(count, plotWidth);

  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${WIDTH} ${height}`} className="w-full" role="img">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={margin.left} x2={WIDTH - margin.right} y1={y(tick)} y2={y(tick)} stroke={AXIS_COLOR} />
            <text
              x={margin.left - 4}
              y={y(tick)}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={9}
              fill={TEXT_COLOR}
            >
              {format.axis(tick)}
            </text>
          </g>
        ))}
        {data.labels.map((rawLabel, index) => {
          if (index % stride !== 0) return null;
          const label = rawLabel || emptyLabel;
          const x = center(index);
          const top = height - margin.bottom + 10;
          return (
            <text
              key={`${index}:${label}`}
              x={x}
              y={top}
              fontSize={9}
              fill="currentColor"
              textAnchor={rotate ? 'end' : 'middle'}
              transform={rotate ? `rotate(-40 ${x} ${top})` : undefined}
            >
              <title>{label}</title>
              {shorten(label, rotate ? 14 : Math.max(4, Math.floor(band / 5.5)))}
            </text>
          );
        })}
        {type === 'line'
          ? data.series.map((series, index) => {
              const color = colors[index % colors.length]!;
              const points = series.values.flatMap((value, entry) =>
                value === null ? [] : [{ x: center(entry), y: y(value), value, entry }],
              );
              return (
                <g key={series.field}>
                  <polyline
                    points={points.map((point) => `${point.x},${point.y}`).join(' ')}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                  {points.map((point) => (
                    <g key={point.entry}>
                      <circle cx={point.x} cy={point.y} r={3} fill={color}>
                        <title>{`${data.labels[point.entry] || emptyLabel} · ${seriesNames[index]}: ${format.value(point.value)}`}</title>
                      </circle>
                      {showValues && (
                        <text x={point.x} y={point.y - 6} textAnchor="middle" fontSize={9} fill={TEXT_COLOR}>
                          {format.axis(point.value)}
                        </text>
                      )}
                    </g>
                  ))}
                </g>
              );
            })
          : data.series.map((series, index) =>
              series.values.map((value, entry) => {
                if (value === null) return null;
                const x = center(entry) - (barWidth * seriesCount) / 2 + index * barWidth;
                const top = y(Math.max(0, value));
                const bottom = y(Math.min(0, value));
                return (
                  <g key={`${series.field}-${entry}`}>
                    <rect
                      x={x}
                      y={top}
                      width={Math.max(1, barWidth - 1)}
                      height={Math.max(1, bottom - top)}
                      rx={2}
                      fill={colors[index % colors.length]}
                    >
                      <title>{`${data.labels[entry] || emptyLabel} · ${seriesNames[index]}: ${format.value(value)}`}</title>
                    </rect>
                    {showValues && (
                      <text
                        x={x + barWidth / 2}
                        y={top - 3}
                        textAnchor="middle"
                        fontSize={9}
                        fill={TEXT_COLOR}
                      >
                        {format.axis(value)}
                      </text>
                    )}
                  </g>
                );
              }),
            )}
        <line
          x1={margin.left}
          x2={WIDTH - margin.right}
          y1={y(0)}
          y2={y(0)}
          stroke="var(--muted-foreground)"
          strokeOpacity={0.5}
        />
      </svg>
      {data.series.length > 1 && (
        <Legend
          items={seriesNames.map((label, index) => ({ label, color: colors[index % colors.length]! }))}
        />
      )}
    </div>
  );
}

/** Draws chart data as an SVG column, bar, line or pie chart that scales with its container. */
export function ChartView(props: ChartViewProps) {
  switch (props.type) {
    case 'pie':
      return <PieChart {...props} />;
    case 'bar':
      return <BarChart {...props} />;
    default:
      return <VerticalChart {...props} />;
  }
}
