export type CoordinateFormat = 'decimal' | 'dms';

function toDms(value: number, positive: string, negative: string, precision: number): string {
  const hemisphere = value >= 0 ? positive : negative;
  const decimals = Math.max(0, precision - 4);
  // Round the total seconds first, so 59.99…″ carries into the minutes instead of showing 60″.
  const scale = 10 ** decimals;
  const totalSeconds = Math.round(Math.abs(value) * 3600 * scale) / scale;
  const degrees = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds - degrees * 3600) / 60);
  const seconds = (totalSeconds - degrees * 3600 - minutes * 60).toFixed(decimals);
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
