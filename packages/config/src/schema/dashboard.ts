import { z } from 'zod';
import { IdSchema } from './common.ts';

/** Share of the parent row or column, in percent. Cells without one split the rest evenly. */
const CellSizeSchema = z.number().positive().max(100);

/** The map. A dashboard grid has exactly one. */
export const DashboardMapCellSchema = z.object({
  type: z.literal('map'),
  size: CellSizeSchema.optional(),
});

/** A card showing `panel` widgets; several widgets become tabs. */
export const DashboardWidgetsCellSchema = z.object({
  type: z.literal('widgets'),
  size: CellSizeSchema.optional(),
  /** Ids of `panel` widgets, in tab order. */
  widgetIds: z.array(IdSchema).min(1),
});

export type DashboardMapCell = z.infer<typeof DashboardMapCellSchema>;
export type DashboardWidgetsCell = z.infer<typeof DashboardWidgetsCellSchema>;
export interface DashboardSplit {
  /** `row` lays its children side by side, `column` stacks them. */
  type: 'row' | 'column';
  size?: number | undefined;
  children: DashboardNode[];
}
export type DashboardNode = DashboardSplit | DashboardMapCell | DashboardWidgetsCell;

export const DashboardSplitSchema: z.ZodType<DashboardSplit> = z.object({
  type: z.enum(['row', 'column']),
  size: CellSizeSchema.optional(),
  get children() {
    return z.array(DashboardNodeSchema).min(1);
  },
});

export const DashboardNodeSchema: z.ZodType<DashboardNode> = z.union([
  DashboardMapCellSchema,
  DashboardWidgetsCellSchema,
  DashboardSplitSchema,
]);

/** Every node of a dashboard grid, depth first. */
export function dashboardNodes(node: DashboardNode): DashboardNode[] {
  return node.type === 'row' || node.type === 'column'
    ? [node, ...node.children.flatMap(dashboardNodes)]
    : [node];
}

/**
 * Grid of the `dashboard` layout theme (Web AppBuilder Dashboard theme):
 * rows and columns of cards around the map. `panel` widgets not placed in it
 * open from the header as in the other themes.
 */
export const DashboardGridSchema = DashboardNodeSchema.refine(
  (grid) => dashboardNodes(grid).filter((node) => node.type === 'map').length === 1,
  { message: 'A dashboard grid must contain exactly one map cell' },
);
