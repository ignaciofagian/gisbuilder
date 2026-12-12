import type { AppConfigInput, Basemap, LayerInput } from '@ignaciofagian/gisbuilder-config';
import type { PreviewView } from '@ignaciofagian/gisbuilder-config/preview';
import type { LazyExoticComponent, ReactNode } from 'react';

/** A validation problem inside a widget's config, with its path relative to `config`. */
export interface SettingsIssue {
  path: readonly PropertyKey[];
  message: string;
}

/**
 * What the app builder offers to a widget's settings page, so it can show
 * pickers (layers, basemaps, the preview's extent) without knowing the builder.
 * It plays the role of `this.map` / the web map in WAB's `setting/Setting.js`.
 */
export interface SettingsContext {
  /** Operational layers of the app being edited, as written in the config. */
  readonly layers: readonly LayerInput[];
  readonly basemaps: readonly Basemap[];
  readonly app: AppConfigInput;
  /** Reads the camera of the live preview (e.g. to capture a bookmark extent). */
  getPreviewView: () => Promise<PreviewView>;
}

/** Props of a widget's settings page. `value` is the config as stored in `app.json` (defaults may be omitted). */
export interface WidgetSettingsProps<TConfigInput = Record<string, unknown>> {
  value: TConfigInput;
  /** Replaces the whole config. (Method syntax keeps specific settings assignable to the generic definition.) */
  onChange(next: TConfigInput): void;
  issues: readonly SettingsIssue[];
  context: SettingsContext;
}

/**
 * A function component written with the "bivariance hack" (a method type), so a
 * definition whose settings take a specific config type stays assignable to
 * the registry's generic `WidgetDefinition`.
 */
type SettingsFunction<TConfigInput> = {
  bivarianceHack(props: WidgetSettingsProps<TConfigInput>): ReactNode;
}['bivarianceHack'];

export type WidgetSettingsComponent<TConfigInput = Record<string, unknown>> =
  SettingsFunction<TConfigInput> | LazyExoticComponent<SettingsFunction<TConfigInput>>;
