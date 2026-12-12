import type { UnitSystem } from '@ignaciofagian/gisbuilder-config';

const METERS_PER_FOOT = 0.3048;
const FEET_PER_MILE = 5280;
const SQUARE_METERS_PER_HECTARE = 10_000;
const SQUARE_METERS_PER_SQUARE_KM = 1_000_000;
const SQUARE_FEET_PER_ACRE = 43_560;
const ACRES_PER_SQUARE_MILE = 640;

export interface MeasureValue {
  value: number;
  unit: string;
}

/** Picks a readable unit for a length in meters. */
export function distanceValue(meters: number, system: UnitSystem): MeasureValue {
  if (system === 'imperial') {
    const feet = meters / METERS_PER_FOOT;
    // Feet up to a tenth of a mile (528 ft), miles beyond.
    return feet < FEET_PER_MILE / 10
      ? { value: feet, unit: 'ft' }
      : { value: feet / FEET_PER_MILE, unit: 'mi' };
  }
  return meters < 1000 ? { value: meters, unit: 'm' } : { value: meters / 1000, unit: 'km' };
}

/** Picks a readable unit for an area in square meters. */
export function areaValue(squareMeters: number, system: UnitSystem): MeasureValue {
  if (system === 'imperial') {
    const squareFeet = squareMeters / (METERS_PER_FOOT * METERS_PER_FOOT);
    const acres = squareFeet / SQUARE_FEET_PER_ACRE;
    if (acres < 1) return { value: squareFeet, unit: 'ft²' };
    if (acres < ACRES_PER_SQUARE_MILE) return { value: acres, unit: 'ac' };
    return { value: acres / ACRES_PER_SQUARE_MILE, unit: 'mi²' };
  }
  if (squareMeters < SQUARE_METERS_PER_HECTARE) return { value: squareMeters, unit: 'm²' };
  if (squareMeters < SQUARE_METERS_PER_SQUARE_KM)
    return { value: squareMeters / SQUARE_METERS_PER_HECTARE, unit: 'ha' };
  return { value: squareMeters / SQUARE_METERS_PER_SQUARE_KM, unit: 'km²' };
}

/** Fewer decimals for larger numbers: 1.234, 12.34, 123.4, 1,234. */
function fractionDigits(value: number): number {
  const magnitude = Math.abs(value);
  if (magnitude >= 1000) return 0;
  if (magnitude >= 100) return 1;
  if (magnitude >= 10) return 2;
  return magnitude === 0 ? 0 : 3;
}

export function formatMeasureValue({ value, unit }: MeasureValue, locale: string): string {
  const digits = fractionDigits(value);
  const number = new Intl.NumberFormat(locale, {
    maximumFractionDigits: digits,
    minimumFractionDigits: 0,
  }).format(value);
  return `${number} ${unit}`;
}

export function formatDistance(meters: number, system: UnitSystem, locale: string): string {
  return formatMeasureValue(distanceValue(meters, system), locale);
}

export function formatArea(squareMeters: number, system: UnitSystem, locale: string): string {
  return formatMeasureValue(areaValue(squareMeters, system), locale);
}
