/** An sRGB color with 0-255 channels and a 0-1 alpha. */
export interface RgbaColor {
  r: number;
  g: number;
  b: number;
  a: number;
}

const HEX_COLOR = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB_COLOR = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+%?))?\s*\)$/i;

function parseHex(value: string): RgbaColor | null {
  const match = HEX_COLOR.exec(value);
  if (!match?.[1]) return null;
  let digits = match[1];
  if (digits.length <= 4) digits = [...digits].map((digit) => digit + digit).join('');
  const channel = (index: number): number => Number.parseInt(digits.slice(index * 2, index * 2 + 2), 16);
  return { r: channel(0), g: channel(1), b: channel(2), a: digits.length === 8 ? channel(3) / 255 : 1 };
}

function parseRgb(value: string): RgbaColor | null {
  const match = RGB_COLOR.exec(value);
  if (!match) return null;
  const alpha = match[4];
  const a =
    alpha === undefined ? 1 : alpha.endsWith('%') ? Number.parseFloat(alpha) / 100 : Number.parseFloat(alpha);
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a };
}

let probe: CanvasRenderingContext2D | null | undefined;

/** Lets the browser resolve any CSS color (named colors, hsl(), oklch()...) by painting one pixel. */
function parseWithCanvas(value: string): RgbaColor | null {
  if (probe === undefined) {
    try {
      probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    } catch {
      probe = null;
    }
  }
  if (!probe) return null;
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = '#000';
  probe.fillStyle = value;
  probe.fillRect(0, 0, 1, 1);
  const [r = 0, g = 0, b = 0, a = 0] = probe.getImageData(0, 0, 1, 1).data;
  return { r, g, b, a: a / 255 };
}

/** Parses a CSS color string. Returns `null` for values that are not colors. */
export function parseCssColor(value: string): RgbaColor | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase() === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  return parseHex(trimmed) ?? parseRgb(trimmed) ?? parseWithCanvas(trimmed);
}

/** `#rrggbb`, ignoring alpha. */
export function toHexColor(color: RgbaColor): `#${string}` {
  const channel = (value: number): string =>
    Math.round(Math.min(255, Math.max(0, value)))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
}

/**
 * Resolves a theme token (a CSS custom property such as `--primary`) to a hex
 * color, for libraries that need concrete colors (canvas, WebGL, PDF).
 */
export function resolveThemeColor(variable: `--${string}`, fallback: `#${string}`): `#${string}` {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable);
  const color = value ? parseCssColor(value) : null;
  return color && color.a > 0 ? toHexColor(color) : fallback;
}
