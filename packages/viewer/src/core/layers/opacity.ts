/**
 * Combines a style's own opacity value with the user-controlled layer opacity.
 * Constants are multiplied; zoom curves get each output multiplied (zoom
 * expressions may not be nested); other expressions are wrapped in `*`.
 */
export function combineOpacity(base: unknown, opacity: number): unknown {
  if (base === undefined || base === null) return opacity;
  if (typeof base === 'number') return roundOpacity(base * opacity);
  if (!Array.isArray(base)) return opacity;
  if (opacity === 1) return base;

  const [operator] = base as unknown[];
  if ((operator === 'interpolate' || operator === 'step') && isZoomInput(base)) {
    return scaleCurveOutputs(base, opacity);
  }
  return ['*', base, opacity];
}

function isZoomInput(expression: unknown[]): boolean {
  const input = expression[0] === 'interpolate' ? expression[2] : expression[1];
  return Array.isArray(input) && input[0] === 'zoom';
}

function scaleCurveOutputs(expression: unknown[], opacity: number): unknown[] {
  const scaled = [...expression];
  const scale = (value: unknown): unknown =>
    typeof value === 'number' ? roundOpacity(value * opacity) : ['*', value, opacity];

  if (expression[0] === 'interpolate') {
    // ['interpolate', interpolation, input, stop1, output1, stop2, output2, ...]
    for (let index = 4; index < scaled.length; index += 2) scaled[index] = scale(scaled[index]);
  } else {
    // ['step', input, output0, stop1, output1, ...]
    scaled[2] = scale(scaled[2]);
    for (let index = 4; index < scaled.length; index += 2) scaled[index] = scale(scaled[index]);
  }
  return scaled;
}

function roundOpacity(value: number): number {
  return Math.round(value * 1000) / 1000;
}
