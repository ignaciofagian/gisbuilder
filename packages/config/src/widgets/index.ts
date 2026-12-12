import type { z } from 'zod';
import { AccountWidgetConfigSchema } from './account.ts';
import { AddDataWidgetConfigSchema } from './add-data.ts';
import { AttributeTableWidgetConfigSchema } from './attribute-table.ts';
import { ChartWidgetConfigSchema } from './chart.ts';
import { DrawWidgetConfigSchema } from './draw.ts';
import { EditWidgetConfigSchema } from './edit.ts';
import { FilterWidgetConfigSchema } from './filter.ts';
import { IndicatorWidgetConfigSchema } from './indicator.ts';
import { InfoSummaryWidgetConfigSchema } from './info-summary.ts';
import { MeasureWidgetConfigSchema } from './measure.ts';
import { NearMeWidgetConfigSchema } from './near-me.ts';
import { OverviewMapWidgetConfigSchema } from './overview-map.ts';
import { PrintWidgetConfigSchema } from './print.ts';
import { QueryWidgetConfigSchema } from './query.ts';
import { SearchWidgetConfigSchema } from './search.ts';
import { SelectWidgetConfigSchema } from './select.ts';
import { SwipeWidgetConfigSchema } from './swipe.ts';
import { TimeSliderWidgetConfigSchema } from './time-slider.ts';
import {
  AboutWidgetConfigSchema,
  BasemapGalleryWidgetConfigSchema,
  BookmarksWidgetConfigSchema,
  CoordinatesWidgetConfigSchema,
  ExtentNavigateWidgetConfigSchema,
  FullscreenWidgetConfigSchema,
  HomeWidgetConfigSchema,
  LayerListWidgetConfigSchema,
  LegendWidgetConfigSchema,
  LocateWidgetConfigSchema,
  ScaleBarWidgetConfigSchema,
  ShareWidgetConfigSchema,
  SplashWidgetConfigSchema,
  ZoomWidgetConfigSchema,
} from './simple-widgets.ts';

export * from './account.ts';
export * from './add-data.ts';
export * from './attribute-table.ts';
export * from './chart.ts';
export * from './draw.ts';
export * from './edit.ts';
export * from './filter.ts';
export * from './indicator.ts';
export * from './info-summary.ts';
export * from './measure.ts';
export * from './near-me.ts';
export * from './overview-map.ts';
export * from './print.ts';
export * from './query.ts';
export * from './search.ts';
export * from './select.ts';
export * from './simple-widgets.ts';
export * from './swipe.ts';
export * from './time-slider.ts';
export * from './where-template.ts';

/**
 * Config schemas of the widgets shipped with the viewer, keyed by widget type.
 * This is the public contract that tools (like the migrator) target when they
 * generate widget configuration. Third-party widgets define their own schemas.
 */
export const builtinWidgetConfigSchemas = {
  about: AboutWidgetConfigSchema,
  account: AccountWidgetConfigSchema,
  'add-data': AddDataWidgetConfigSchema,
  'attribute-table': AttributeTableWidgetConfigSchema,
  'basemap-gallery': BasemapGalleryWidgetConfigSchema,
  bookmarks: BookmarksWidgetConfigSchema,
  chart: ChartWidgetConfigSchema,
  coordinates: CoordinatesWidgetConfigSchema,
  draw: DrawWidgetConfigSchema,
  edit: EditWidgetConfigSchema,
  'extent-navigate': ExtentNavigateWidgetConfigSchema,
  filter: FilterWidgetConfigSchema,
  fullscreen: FullscreenWidgetConfigSchema,
  home: HomeWidgetConfigSchema,
  indicator: IndicatorWidgetConfigSchema,
  'info-summary': InfoSummaryWidgetConfigSchema,
  'layer-list': LayerListWidgetConfigSchema,
  legend: LegendWidgetConfigSchema,
  locate: LocateWidgetConfigSchema,
  measure: MeasureWidgetConfigSchema,
  'near-me': NearMeWidgetConfigSchema,
  'overview-map': OverviewMapWidgetConfigSchema,
  print: PrintWidgetConfigSchema,
  query: QueryWidgetConfigSchema,
  'scale-bar': ScaleBarWidgetConfigSchema,
  search: SearchWidgetConfigSchema,
  select: SelectWidgetConfigSchema,
  share: ShareWidgetConfigSchema,
  splash: SplashWidgetConfigSchema,
  swipe: SwipeWidgetConfigSchema,
  'time-slider': TimeSliderWidgetConfigSchema,
  zoom: ZoomWidgetConfigSchema,
} as const;

export type BuiltinWidgetType = keyof typeof builtinWidgetConfigSchemas;

/** Config accepted on disk for a built-in widget (defaults may be omitted). */
export type BuiltinWidgetConfigInput<T extends BuiltinWidgetType> = z.input<
  (typeof builtinWidgetConfigSchemas)[T]
>;

/** Resolved config of a built-in widget (defaults applied). */
export type BuiltinWidgetConfig<T extends BuiltinWidgetType> = z.infer<
  (typeof builtinWidgetConfigSchemas)[T]
>;

export function isBuiltinWidgetType(type: string): type is BuiltinWidgetType {
  return Object.hasOwn(builtinWidgetConfigSchemas, type);
}
