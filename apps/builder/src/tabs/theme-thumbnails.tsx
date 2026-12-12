import type { LayoutThemeId } from '@ignaciofagian/gisbuilder-config';

/**
 * Small schematic of each layout theme: header, panels and launchers, drawn
 * with the current colors so the choice is obvious at a glance.
 */
export function ThemeThumbnail({
  id,
  header,
  accent,
}: {
  id: LayoutThemeId;
  header: string;
  accent: string;
}) {
  const map = 'oklch(0.93 0.03 160)';
  const panel = 'white';
  const line = 'oklch(0.85 0 0)';
  const dots = (x: number, y: number, count: number, vertical = false) =>
    Array.from({ length: count }, (_, index) => (
      <rect
        key={index}
        x={vertical ? x : x + index * 9}
        y={vertical ? y + index * 9 : y}
        width="6"
        height="6"
        rx="1.5"
        fill={id === 'launchpad' || id === 'dart' || id === 'jewelry-box' ? accent : 'white'}
        opacity={0.9}
      />
    ));

  return (
    <svg viewBox="0 0 160 100" className="h-auto w-full" aria-hidden="true">
      <rect width="160" height="100" fill={map} />
      <path d="M0 70 Q40 50 80 65 T160 55" stroke="oklch(0.8 0.05 230)" strokeWidth="6" fill="none" />
      {id === 'foldable' && (
        <>
          <rect width="160" height="16" fill={header} />
          {dots(118, 5, 4)}
          <rect x="110" y="16" width="50" height="84" fill={panel} stroke={line} />
          <rect x="116" y="24" width="30" height="4" rx="2" fill={line} />
        </>
      )}
      {id === 'tab' && (
        <>
          <rect width="160" height="16" fill={header} />
          <rect x="0" y="16" width="14" height="84" fill={header} opacity={0.85} />
          {dots(4, 22, 4, true)}
          <rect x="14" y="16" width="48" height="84" fill={panel} stroke={line} />
          <rect x="20" y="24" width="30" height="4" rx="2" fill={line} />
        </>
      )}
      {id === 'jewelry-box' && (
        <>
          <rect width="160" height="16" fill={header} />
          <rect x="60" y="22" width="42" height="16" rx="3" fill={panel} stroke={line} />
          {dots(65, 27, 4)}
          <rect x="110" y="16" width="50" height="84" fill={panel} stroke={line} />
          <rect x="116" y="24" width="30" height="4" rx="2" fill={line} />
        </>
      )}
      {id === 'launchpad' && (
        <>
          <rect x="6" y="6" width="56" height="14" rx="3" fill={header} />
          <rect x="6" y="80" width="50" height="14" rx="3" fill={panel} stroke={line} />
          {dots(11, 84, 5)}
          <rect x="6" y="26" width="40" height="48" rx="3" fill={panel} stroke={line} />
          <rect x="50" y="26" width="40" height="48" rx="3" fill={panel} stroke={line} />
        </>
      )}
      {id === 'dashboard' && (
        <>
          <rect width="160" height="16" fill={header} />
          <rect x="0" y="16" width="160" height="84" fill="oklch(0.9 0 0)" />
          <rect x="4" y="20" width="40" height="36" rx="2" fill={panel} stroke={line} />
          <rect x="4" y="60" width="40" height="36" rx="2" fill={panel} stroke={line} />
          <rect x="9" y="26" width="24" height="4" rx="2" fill={accent} />
          <rect x="9" y="66" width="24" height="4" rx="2" fill={accent} />
          <rect x="48" y="20" width="108" height="76" rx="2" fill={map} />
          <path d="M48 80 Q80 64 110 76 T156 70" stroke="oklch(0.8 0.05 230)" strokeWidth="5" fill="none" />
        </>
      )}
      {id === 'dart' && (
        <>
          <rect x="30" y="80" width="100" height="14" rx="7" fill={header} />
          {dots(70, 84, 5)}
          <rect x="48" y="16" width="52" height="48" rx="3" fill={panel} stroke={line} />
          <rect x="56" y="24" width="52" height="48" rx="3" fill={panel} stroke={line} />
        </>
      )}
    </svg>
  );
}
