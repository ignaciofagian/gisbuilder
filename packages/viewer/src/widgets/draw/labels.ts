import type { DrawStyle, UnitSystem } from '@ignaciofagian/gisbuilder-config';
import type { Feature, FeatureCollection, Point } from 'geojson';
import type { GeoJSONStoreFeatures } from 'terra-draw';
// Measurements are computed and worded like the measure widget's.
import { measureGeometry } from '@/widgets/measure/measurement';
import { formatArea, formatDistance } from '@/widgets/measure/units';
import { shapeStyle } from './draw-features';

export interface LabelOptions {
  showMeasurements: boolean;
  unitSystem: UnitSystem;
  locale: string;
  fallback: DrawStyle;
}

/**
 * Point features carrying the text drawn on the map: labels of text shapes,
 * and (optionally) the length or area of lines and polygons.
 */
export function drawLabels(
  shapes: readonly GeoJSONStoreFeatures[],
  options: LabelOptions,
): FeatureCollection<Point> {
  const features: Feature<Point>[] = [];
  for (const shape of shapes) {
    const style = shapeStyle(shape.properties, options.fallback);
    const { mode, text } = shape.properties;
    if (mode === 'text' && shape.geometry.type === 'Point') {
      features.push({
        type: 'Feature',
        geometry: shape.geometry,
        properties: {
          label: typeof text === 'string' ? text : '',
          color: style.color,
          size: style.textSize,
          kind: 'text',
        },
      });
      continue;
    }
    if (!options.showMeasurements || mode === 'point') continue;
    const measurement = measureGeometry(shape.geometry);
    if (!measurement || measurement.tool === 'location') continue;
    const label =
      measurement.tool === 'distance'
        ? formatDistance(measurement.meters, options.unitSystem, options.locale)
        : formatArea(measurement.squareMeters, options.unitSystem, options.locale);
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: measurement.anchor },
      properties: { label, color: style.color, size: 12, kind: 'measurement' },
    });
  }
  return { type: 'FeatureCollection', features };
}
