import type {
  WidgetConfigVersioning,
  WidgetInstance,
  WidgetPlacement,
  WidgetPlacementType,
} from '@ignaciofagian/gisbuilder-config';
import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import type { z } from 'zod';
import type { WidgetMessages } from '../i18n/messages';
import type { WidgetSettingsComponent } from './settings';

export interface WidgetProps<TConfig> {
  /** The instance config, already validated and with defaults applied. */
  config: TConfig;
  instance: WidgetInstance;
}

export type WidgetComponent<TConfig> = ComponentType<WidgetProps<TConfig>>;

/**
 * Everything the viewer needs to know about a widget type. Widgets are
 * self-contained: a definition, a config schema and a (lazily loaded) component.
 *
 * The optional builder fields play the role of WAB's widget `manifest.json`
 * and `setting/` folder: they tell the app builder how to add the widget and
 * which settings page to show. The viewer itself never uses them.
 */
export interface WidgetDefinition<TConfig = unknown, TConfigInput = unknown> {
  /** Unique type id referenced from the app config (`widgets[].type`). */
  readonly type: string;
  /** Default title, overridable per instance. */
  readonly title: string;
  /** Default icon, overridable per instance with a Lucide icon name. */
  readonly icon: LucideIcon;
  /** One sentence shown in the builder's widget catalog. */
  readonly description?: string;
  readonly configSchema: z.ZodType<TConfig, TConfigInput>;
  /**
   * Version of the config format and the steps that upgrade older configs,
   * like WAB's widget `VersionManager`. Omit it while the format is at
   * version 1. `configSchema` always describes the current version.
   */
  readonly versioning?: WidgetConfigVersioning;
  /** Placements the widget can render in. */
  readonly placements: readonly WidgetPlacementType[];
  /**
   * As a `map-control`: `compact` (the default) for icon-sized controls that
   * stack against the map edge, such as zoom or home; `wide` for controls that
   * sit beside them, such as search or coordinates.
   */
  readonly mapControlSize?: 'compact' | 'wide';
  /** Prefer `React.lazy` so the widget code is only loaded when used. */
  readonly component: WidgetComponent<TConfig>;
  /**
   * The widget's own translations (namespace `widget.<type>`), like WAB's
   * widget `nls/` folder: lazy loaders by locale, `en` required. Usually
   * `widgetMessages(import.meta.glob('./nls/*.json'))`. The keys `title` and
   * `description` translate the two fields above (an instance title still wins).
   * Components read them with `useWidgetTranslation()`.
   */
  readonly messages?: WidgetMessages;

  /** Builder: config written when the widget is added. Defaults to an empty object (schema defaults apply). */
  readonly defaultConfig?: TConfigInput;
  /** Builder: placement used when the widget is added. Defaults to the first of `placements`. */
  readonly defaultPlacement?: WidgetPlacement;
  /** Builder: the app can hold at most one instance (e.g. zoom, home, splash). */
  readonly singleton?: boolean;
  /**
   * Builder: the widget's settings page, like WAB's `setting/Setting.js`. Use
   * `React.lazy(() => import('./settings/...'))` so it never ships with the viewer.
   * Without it, the builder generates a simple form from `configSchema`.
   */
  readonly settings?: WidgetSettingsComponent<TConfigInput>;
}

/** Identity helper that infers the config types from the schema. */
export function defineWidget<TConfig, TConfigInput>(
  definition: WidgetDefinition<TConfig, TConfigInput>,
): WidgetDefinition<TConfig, TConfigInput> {
  return definition;
}
