import { z } from 'zod';
import { BoundsSchema } from '../schema/common.ts';

// Configuration contracts of the built-in widgets. Each schema is the single
// source of truth for what a widget accepts; the viewer validates instance
// configs against them and tools like the migrator generate configs from them.

export const ZoomWidgetConfigSchema = z.object({
  /** Also show a compass button that resets the bearing. */
  showCompass: z.boolean().default(false),
});

/** Returns to the application's initial view. */
export const HomeWidgetConfigSchema = z.object({});

export const LocateWidgetConfigSchema = z.object({
  zoom: z.number().min(0).max(24).default(15),
  /** Keep following the user's position after the first fix. */
  trackUser: z.boolean().default(false),
});

export const ScaleBarWidgetConfigSchema = z.object({
  unit: z.enum(['metric', 'imperial', 'nautical']).default('metric'),
  maxWidth: z.number().int().positive().default(120),
});

export const CoordinatesWidgetConfigSchema = z.object({
  format: z.enum(['decimal', 'dms']).default('decimal'),
  precision: z.number().int().min(0).max(10).default(5),
});

export const LegendWidgetConfigSchema = z.object({
  /** Show legends of layers that are currently hidden. */
  includeHiddenLayers: z.boolean().default(false),
  /** Restrict the legend to these layer ids. All listed layers when omitted. */
  layerIds: z.array(z.string()).optional(),
});

export const LayerListWidgetConfigSchema = z.object({
  showOpacity: z.boolean().default(true),
  showLegend: z.boolean().default(true),
});

export const BasemapGalleryWidgetConfigSchema = z.object({
  /** Restrict the gallery to these basemap ids. All configured basemaps when omitted. */
  basemapIds: z.array(z.string()).optional(),
});

export const BookmarkSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  bounds: BoundsSchema,
  thumbnail: z.string().optional(),
});

export const BookmarksWidgetConfigSchema = z.object({
  bookmarks: z.array(BookmarkSchema).default([]),
});

export const AboutWidgetConfigSchema = z.object({
  /** HTML content. Sanitized before rendering. */
  content: z.string().default(''),
});

export const SplashWidgetConfigSchema = z.object({
  title: z.string().optional(),
  /** HTML content. Sanitized before rendering. */
  content: z.string().default(''),
  confirmLabel: z.string().default('OK'),
  /** When set, the user must tick a checkbox with this text before closing. */
  confirmationText: z.string().optional(),
  /** Remember dismissal in local storage instead of showing it on every visit. */
  showOnce: z.boolean().default(false),
});

export type ZoomWidgetConfig = z.infer<typeof ZoomWidgetConfigSchema>;
export type HomeWidgetConfig = z.infer<typeof HomeWidgetConfigSchema>;
export type LocateWidgetConfig = z.infer<typeof LocateWidgetConfigSchema>;
export type ScaleBarWidgetConfig = z.infer<typeof ScaleBarWidgetConfigSchema>;
export type CoordinatesWidgetConfig = z.infer<typeof CoordinatesWidgetConfigSchema>;
export type LegendWidgetConfig = z.infer<typeof LegendWidgetConfigSchema>;
export type LayerListWidgetConfig = z.infer<typeof LayerListWidgetConfigSchema>;
export type BasemapGalleryWidgetConfig = z.infer<typeof BasemapGalleryWidgetConfigSchema>;
export type Bookmark = z.infer<typeof BookmarkSchema>;
export type BookmarksWidgetConfig = z.infer<typeof BookmarksWidgetConfigSchema>;
export type AboutWidgetConfig = z.infer<typeof AboutWidgetConfigSchema>;
export type SplashWidgetConfig = z.infer<typeof SplashWidgetConfigSchema>;

/** Toggles full-screen display of the app. */
export const FullscreenWidgetConfigSchema = z.object({});

/** Previous and next view buttons (Web AppBuilder's Extent Navigate). */
export const ExtentNavigateWidgetConfigSchema = z.object({
  /** How many past views are remembered. */
  historySize: z.number().int().min(2).max(100).default(30),
});

export const ShareChannelSchema = z.enum(['copy', 'email', 'x', 'facebook', 'linkedin']);

/** Shares a link to the app, optionally at the current view. */
export const ShareWidgetConfigSchema = z.object({
  /** Put the current map view in the shared link. */
  includeView: z.boolean().default(true),
  /** Ways to share, in order. The device share sheet is offered too when available. */
  channels: z.array(ShareChannelSchema).min(1).default(['copy', 'email', 'x', 'facebook', 'linkedin']),
});

export type FullscreenWidgetConfig = z.infer<typeof FullscreenWidgetConfigSchema>;
export type ExtentNavigateWidgetConfig = z.infer<typeof ExtentNavigateWidgetConfigSchema>;
export type ShareChannel = z.infer<typeof ShareChannelSchema>;
export type ShareWidgetConfig = z.infer<typeof ShareWidgetConfigSchema>;
