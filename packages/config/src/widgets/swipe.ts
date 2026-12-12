import { z } from 'zod';

export const SwipeOrientationSchema = z.enum(['vertical', 'horizontal']);

export const SwipeWidgetConfigSchema = z.object({
  /** Layers the user can swipe. Every listed layer when omitted. */
  layerIds: z.array(z.string()).optional(),
  /** Layers swiped initially. The top-most offered layer when omitted. */
  defaultLayerIds: z.array(z.string()).optional(),
  /** `vertical`: the divider is a vertical line moved left and right. */
  orientation: SwipeOrientationSchema.default('vertical'),
  /** Let the user switch the orientation. */
  allowOrientationChange: z.boolean().default(true),
  /** Initial divider position, as a fraction of the map width (or height). */
  position: z.number().min(0).max(1).default(0.5),
  /**
   * Side of the divider where the swiped layers stay visible: `start` is the
   * left (vertical) or top (horizontal) side.
   */
  revealSide: z.enum(['start', 'end']).default('start'),
  /** Start swiping as soon as the widget is opened. */
  activeOnOpen: z.boolean().default(true),
});

export type SwipeOrientation = z.infer<typeof SwipeOrientationSchema>;
export type SwipeWidgetConfig = z.infer<typeof SwipeWidgetConfigSchema>;
