import { describe, expect, it } from 'vitest';
import { parseAppConfig } from '../parse.ts';
import { CURRENT_SCHEMA_VERSION } from '../schema/app.ts';
import { APP_MIGRATIONS, migrateAppConfig, type AppMigration } from './app-migrations.ts';
import { migrateWidgetConfig, type WidgetConfigVersioning } from './widget-migrations.ts';

const minimal = {
  schemaVersion: 1,
  app: { title: 'Test' },
  map: {
    initialView: { center: [0, 0], zoom: 2 },
    basemaps: [
      { id: 'osm', title: 'OSM', source: { type: 'raster', tiles: ['https://tile/{z}/{x}/{y}.png'] } },
    ],
    activeBasemapId: 'osm',
  },
};

// A made-up history: version 1 had `layout.side`, version 2 renamed it, version 3 dropped `legacy`.
const steps: AppMigration[] = [
  {
    from: 1,
    description: 'Rename layout.side to layout.panelSide',
    migrate: ({ layout, ...rest }) => {
      const { side, ...others } = (layout ?? {}) as Record<string, unknown>;
      return { ...rest, layout: side === undefined ? others : { ...others, panelSide: side } };
    },
  },
  {
    from: 2,
    description: 'Remove legacy',
    migrate: ({ legacy: _legacy, ...rest }) => rest,
  },
];

describe('migrateAppConfig', () => {
  it('upgrades a document step by step and stamps each version', () => {
    const input = { schemaVersion: 1, layout: { side: 'right' }, legacy: true };
    const result = migrateAppConfig(input, steps, 3);
    expect(result).toEqual({
      success: true,
      document: { schemaVersion: 3, layout: { panelSide: 'right' } },
      from: 1,
      to: 3,
      applied: ['Rename layout.side to layout.panelSide', 'Remove legacy'],
    });
    // The input is left as it was.
    expect(input).toEqual({ schemaVersion: 1, layout: { side: 'right' }, legacy: true });
  });

  it('starts from the version of the document', () => {
    const result = migrateAppConfig({ schemaVersion: 2, legacy: 1 }, steps, 3);
    expect(result.success && result.document).toEqual({ schemaVersion: 3 });
  });

  it('refuses a document made by a newer GisBuilder', () => {
    const result = migrateAppConfig({ schemaVersion: 4 }, steps, 3);
    expect(result.success).toBe(false);
    expect(!result.success && result.issues[0]).toMatch(/schema version 4.*reads up to 3/);
  });

  it('reports a gap in the migration steps', () => {
    const result = migrateAppConfig({ schemaVersion: 1 }, steps.slice(1), 3);
    expect(!result.success && result.issues).toEqual(['schemaVersion: no migration from schema version 1']);
  });

  it('leaves input without a valid version to validation', () => {
    for (const input of [null, [], 'app', {}, { schemaVersion: '1' }, { schemaVersion: 0 }]) {
      expect(migrateAppConfig(input, steps, 3)).toMatchObject({ success: true, document: input });
    }
  });

  it('has a step from every released version to the current one', () => {
    for (let from = 1; from < CURRENT_SCHEMA_VERSION; from++) {
      expect(APP_MIGRATIONS.filter((step) => step.from === from)).toHaveLength(1);
    }
    expect(APP_MIGRATIONS.every((step) => step.from < CURRENT_SCHEMA_VERSION)).toBe(true);
  });
});

describe('parseAppConfig', () => {
  it('validates the current version', () => {
    expect(parseAppConfig(minimal).success).toBe(true);
  });

  it('explains that an app made by a newer GisBuilder cannot be read', () => {
    const result = parseAppConfig({ ...minimal, schemaVersion: CURRENT_SCHEMA_VERSION + 1 });
    expect(!result.success && result.issues[0]).toMatch(/Update GisBuilder/);
  });
});

describe('migrateWidgetConfig', () => {
  // A made-up widget whose `units` became `unitSystem` in version 2 and gained `precision` in version 3.
  const versioning: WidgetConfigVersioning = {
    version: 3,
    migrations: {
      1: ({ units, ...rest }) => ({ ...rest, unitSystem: units === 'english' ? 'imperial' : 'metric' }),
      2: (config) => ({ ...config, precision: 2 }),
    },
  };

  it('upgrades configs without a version from version 1', () => {
    const config = { units: 'english' };
    expect(migrateWidgetConfig(config, undefined, versioning)).toEqual({
      success: true,
      config: { unitSystem: 'imperial', precision: 2 },
      version: 3,
    });
    expect(config).toEqual({ units: 'english' });
  });

  it('starts from the instance version', () => {
    expect(migrateWidgetConfig({ unitSystem: 'metric' }, 2, versioning)).toMatchObject({
      config: { unitSystem: 'metric', precision: 2 },
    });
  });

  it('keeps current configs as they are', () => {
    const config = { unitSystem: 'metric', precision: 0 };
    expect(migrateWidgetConfig(config, 3, versioning)).toEqual({ success: true, config, version: 3 });
    expect(migrateWidgetConfig(config, undefined, undefined)).toEqual({ success: true, config, version: 1 });
  });

  it('refuses configs from a newer widget and reports missing steps', () => {
    expect(migrateWidgetConfig({}, 4, versioning)).toEqual({ success: false, reason: 'newer', version: 4 });
    expect(migrateWidgetConfig({}, 1, { version: 2 })).toEqual({
      success: false,
      reason: 'missing-step',
      version: 1,
    });
  });
});
