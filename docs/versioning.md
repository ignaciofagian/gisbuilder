# Versioning and migrations

An `app.json` may be opened years after it was written, by a newer viewer or builder. GisBuilder keeps old files working by versioning two formats independently and upgrading them step by step when they are loaded.

| Format                | Version field                   | Upgraded by                                            |
| --------------------- | ------------------------------- | ------------------------------------------------------ |
| The whole `app.json`  | `schemaVersion`                 | `APP_MIGRATIONS` in `@ignaciofagian/gisbuilder-config` |
| One widget's `config` | `widgets[].version` (default 1) | The widget definition's `versioning`                   |

Widget versions are separate so a widget can change its settings without a new app schema version, and so third-party widgets can version their own settings the same way.

## When files are upgraded

- **Viewer.** `parseAppConfig` upgrades the app format before validating it. Each widget config is upgraded by `resolveWidgets` before the widget's schema validates it. Published apps and exported sites therefore keep working when the viewer is updated.
- **Builder.** Opening a file, a draft or an app from the library upgrades both formats, so the next save writes the current ones. New widgets are written at their current version.
- **Newer files.** A file or a widget made by a newer GisBuilder is not guessed at. The app reports that GisBuilder needs updating; a newer widget fails alone and the rest of the app still loads.

## Deciding whether a change needs a new version

| Change                                                       | Version bump and migration |
| ------------------------------------------------------------ | -------------------------- |
| New optional property with a default                         | No                         |
| New value in an enum, keeping the old ones                   | No                         |
| Property renamed, moved or removed                           | Yes                        |
| New required property                                        | Yes                        |
| Same value, new meaning (units, defaults that change output) | Yes                        |

## Changing the app format

1. Increase `CURRENT_SCHEMA_VERSION` in `packages/config/src/schema/app.ts` and change the schema.
2. Add a step to `APP_MIGRATIONS` in `packages/config/src/migrations/app-migrations.ts`:

   ```ts
   {
     from: 1,
     description: 'Rename layout.side to layout.panelSide',
     migrate: ({ layout, ...rest }) => {
       const { side, ...others } = (layout ?? {}) as Record<string, unknown>;
       return { ...rest, layout: side === undefined ? others : { ...others, panelSide: side } };
     },
   }
   ```

3. Add a test with a document in the old format and the document it must become.

The schema always describes the current version only; old formats exist only in migrations and their tests.

## Changing a widget's settings

Declare the current version and one step per older version in the widget definition. The step receives the old `config` and returns the new one:

```ts
export const measureWidget = defineWidget({
  type: 'measure',
  configSchema: MeasureWidgetConfigSchema,
  versioning: {
    version: 2,
    migrations: {
      1: ({ units, ...rest }) => ({ ...rest, unitSystem: units === 'english' ? 'imperial' : 'metric' }),
    },
  },
  // ...
});
```

For built-in widgets, tools that write configs, such as [wab-to-gisbuilder](https://github.com/ignaciofagian/wab-to-gisbuilder), must write the new `version` next to the new settings.

## Rules for migration steps

- **Pure.** A step works on a copy and returns the result: no network, no clock, no randomness.
- **Never edited after release.** Files in the wild were written by it; fix a mistake with a new step.
- **One version at a time.** A file three versions behind runs three steps in order.
- **Tested.** Every step has a test from an old document to the expected new one. A test also checks that `APP_MIGRATIONS` has a step for every version below the current one.
