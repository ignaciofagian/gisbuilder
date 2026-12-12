export type CoordinateFormat = 'decimal' | 'dms';

function toDms(value: number, positive: string, negative: string, precision: number): string {
  const hemisphere = value >= 0 ? positive : negative;
  const absolute = Math.abs(value);
  const degrees = Math.floor(absolute);
  const minutesFull = (absolute - degrees) * 60;
  const minutes = Math.floor(minutesFull);
  const seconds = ((minutesFull - minutes) * 60).toFixed(Math.max(0, precision - 4));
  return `${degrees}° ${minutes}′ ${seconds}″ ${hemisphere}`;
}

export function formatCoordinates(
  lng: number,
  lat: number,
  format: CoordinateFormat,
  precision: number,
): string {
  if (format === 'dms') return `${toDms(lat, 'N', 'S', precision)}  ${toDms(lng, 'E', 'W', precision)}`;
  return `${lat.toFixed(precision)}, ${lng.toFixed(precision)}`;
}
