import { z } from 'zod';
import { IdSchema, ZoomSchema } from './common.ts';
import { LegendSchema, PopupSchema, StyleLayerSchema } from './presentation.ts';
import { LayerSourceSchema, STYLED_SOURCE_TYPES } from './sources.ts';

export const LayerGroupSchema = z.object({
  id: IdSchema,
  title: z.string().min(1),
  parentId: IdSchema.optional(),
  expanded: z.boolean().default(true),
  /**
   * Initial visibility of the group itself. A layer is drawn only while it and
   * every group above it are visible; hiding a group keeps its children's own state.
   */
  visible: z.boolean().default(true),
});

export const LayerSchema = z
  .object({
    id: IdSchema,
    title: z.string().min(1),
    source: LayerSourceSchema,
    /**
     * MapLibre style layers. Required for `geojson` sources. Optional for
     * `arcgis-feature`: without it the service renderer (`drawingInfo`) is used.
     * Ignored for raster sources.
     */
    style: z.array(StyleLayerSchema).default([]),
    visible: z.boolean().default(true),
    opacity: z.number().min(0).max(1).default(1),
    minZoom: ZoomSchema.optional(),
    maxZoom: ZoomSchema.optional(),
    groupId: IdSchema.optional(),
    /** Whether the layer is listed in table-of-contents style widgets. */
    listed: z.boolean().default(true),
    attribution: z.string().optional(),
    legend: LegendSchema.optional(),
    popup: PopupSchema.optional(),
  })
  .superRefine((layer, ctx) => {
    const needsStyle = (STYLED_SOURCE_TYPES as readonly string[]).includes(layer.source.type);
    if (needsStyle && layer.style.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['style'],
        message: `Layers with a "${layer.source.type}" source need at least one style layer`,
      });
    }
    const localIds = new Set<string>();
    layer.style.forEach((styleLayer, index) => {
      if (localIds.has(styleLayer.id)) {
        ctx.addIssue({ code: 'custom', path: ['style', index, 'id'], message: 'Duplicated style layer id' });
      }
      localIds.add(styleLayer.id);
    });
  });

export type LayerGroup = z.infer<typeof LayerGroupSchema>;
export type LayerGroupInput = z.input<typeof LayerGroupSchema>;
export type Layer = z.infer<typeof LayerSchema>;
export type LayerInput = z.input<typeof LayerSchema>;
