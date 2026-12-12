import { z } from 'zod';
import { BoundsSchema, LngLatSchema } from '../schema/common.ts';

/**
 * Messages exchanged between the app builder and the live preview (the viewer
 * running in an iframe with `?mode=builder`). Both sides validate incoming
 * messages with these schemas and ignore anything else posted to the window.
 */
export const PREVIEW_PROTOCOL_VERSION = 1;

/** Tag carried by every message, so unrelated `postMessage` traffic is ignored. */
export const PREVIEW_CHANNEL = 'gisbuilder-preview';

/** Query parameter value that starts the viewer as a builder preview: `?mode=builder`. */
export const PREVIEW_MODE = 'builder';

/** `edit`: clicks on widgets select them in the builder. `interact`: the preview behaves like the real app. */
export const PreviewInteractionSchema = z.enum(['edit', 'interact']);

/** The map camera, as reported by the preview. */
export const PreviewViewSchema = z.object({
  center: LngLatSchema,
  zoom: z.number(),
  bearing: z.number(),
  pitch: z.number(),
  bounds: BoundsSchema,
});

const message = <T extends string, S extends z.ZodRawShape>(type: T, shape: S) =>
  z.object({ channel: z.literal(PREVIEW_CHANNEL), type: z.literal(type), ...shape });

/** Builder → preview. */
export const BuilderToPreviewMessageSchema = z.discriminatedUnion('type', [
  /**
   * Replaces the previewed config. `mapRevision` changes whenever the map,
   * basemaps, layers or layer groups change: the preview then rebuilds the map
   * (keeping the camera). Other changes are applied without reloading the map.
   */
  message('config/set', { revision: z.number().int(), mapRevision: z.number().int(), config: z.unknown() }),
  message('interaction/set', { interaction: PreviewInteractionSchema }),
  /** Outlines a widget in the preview (`null` clears the outline). */
  message('widget/highlight', { widgetId: z.string().nullable() }),
  /** Opens a `panel` or `dock` widget, as if the user clicked its launcher. */
  message('widget/open', { widgetId: z.string() }),
  message('view/get', { requestId: z.string() }),
  /** Moves the camera back to the configured initial view. */
  message('view/reset', {}),
]);

/** Preview → builder. */
export const PreviewToBuilderMessageSchema = z.discriminatedUnion('type', [
  message('ready', { protocolVersion: z.number().int() }),
  /** The config was applied (`issues` is empty) or rejected. */
  message('config/applied', { revision: z.number().int(), issues: z.array(z.string()) }),
  message('view', { requestId: z.string(), view: PreviewViewSchema }),
  /** A widget was clicked while the preview is in `edit` interaction. */
  message('widget/clicked', { widgetId: z.string() }),
]);

export type PreviewInteraction = z.infer<typeof PreviewInteractionSchema>;
export type PreviewView = z.infer<typeof PreviewViewSchema>;
export type BuilderToPreviewMessage = z.infer<typeof BuilderToPreviewMessageSchema>;
export type PreviewToBuilderMessage = z.infer<typeof PreviewToBuilderMessageSchema>;

/** Distributive `Omit`, so each union member keeps its own fields. */
type WithoutChannel<T> = T extends unknown ? Omit<T, 'channel'> : never;

/** Adds the channel tag to an outgoing message. */
export function previewMessage<T extends BuilderToPreviewMessage | PreviewToBuilderMessage>(
  payload: WithoutChannel<T>,
): T {
  return { ...payload, channel: PREVIEW_CHANNEL } as T;
}

/** Parses a builder → preview message, or returns `null` for unrelated or malformed data. */
export function parseBuilderMessage(data: unknown): BuilderToPreviewMessage | null {
  const result = BuilderToPreviewMessageSchema.safeParse(data);
  return result.success ? result.data : null;
}

/** Parses a preview → builder message, or returns `null` for unrelated or malformed data. */
export function parsePreviewMessage(data: unknown): PreviewToBuilderMessage | null {
  const result = PreviewToBuilderMessageSchema.safeParse(data);
  return result.success ? result.data : null;
}
