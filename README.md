# GisBuilder

> [!WARNING]
> **Beta.** GisBuilder is under active development. The `app.json` format may change before 1.0, and some Web AppBuilder widgets and ArcGIS features are only partly supported. Try it, report what breaks, and pin a version for production use.

GisBuilder is an open-source platform for building web GIS applications on [MapLibre GL JS](https://maplibre.org/) without writing code.

An application is described by a single, validated configuration file, `app.json`. That file sets the map, the basemaps, the operational layers, the widgets, the layout theme and the branding. The GisBuilder viewer renders the application from it, and the GisBuilder builder edits it visually with a live preview.

GisBuilder is designed as a modern successor to configuration-driven map application builders such as ArcGIS Web AppBuilder. Existing Web AppBuilder applications can be migrated with [wab-to-gisbuilder](https://github.com/ignaciofagian/wab-to-gisbuilder).

## Contents

- [Highlights](#highlights)
- [Repository layout](#repository-layout)
- [Requirements](#requirements)
- [Getting started](#getting-started)
- [The application configuration](#the-application-configuration)
- [Viewer](#viewer)
- [Builder](#builder)
- [Self-hosting](#self-hosting)
- [Development](#development)
- [Project status](#project-status)
- [License](#license)

## Highlights

- **Configuration-driven.** A whole application is one `app.json`, validated against a versioned schema that also ships as JSON Schema for editor support.
- **Open map stack.** Built on MapLibre GL JS:
  - vector and raster basemaps;
  - ArcGIS feature and map image services;
  - WMS, GeoJSON and Mapbox/MapLibre styles.
- **Isolated widgets.** Every widget owns its folder, settings schema, translations and lifecycle, so widgets can be added without touching the core.
- **Layout themes.** Five themes cover the common web GIS layouts: a side panel, floating windows, a corner box, side tabs and a bottom dock.
- **Visual builder.**
  - Configure the application, layers, basemaps, widgets and theme with a live preview of the real viewer.
  - Import ArcGIS web maps and Web AppBuilder apps.
- **Self-hosted.** One Docker image runs the builder, keeps your apps and publishes them under `/apps/`.
- **Secured services.** OAuth 2.0 sign-in with PKCE against ArcGIS portals, and resource proxy support.
- **Internationalization.** The interface ships in English and Spanish.

## Repository layout

| Path              | Package                             | Description                                                                          |
| ----------------- | ----------------------------------- | ------------------------------------------------------------------------------------ |
| `packages/config` | `@ignaciofagian/gisbuilder-config`  | The `app.json` contract: Zod schemas, TypeScript types and the generated JSON Schema |
| `packages/viewer` | `@ignaciofagian/gisbuilder-viewer`  | The viewer: React, MapLibre GL JS, Tailwind CSS and shadcn/ui                        |
| `apps/builder`    | `@ignaciofagian/gisbuilder-builder` | The visual application builder                                                       |
| `apps/server`     | `@ignaciofagian/gisbuilder-server`  | The self-hosted server: builder, app library and published apps                      |

## Requirements

- Node.js 22.18 or later
- pnpm 10 (`corepack enable`)

## Getting started

```sh
git clone https://github.com/ignaciofagian/gisbuilder.git
cd gisbuilder
pnpm install
```

| Command        | Starts                                                           |
| -------------- | ---------------------------------------------------------------- |
| `pnpm dev`     | The viewer at `http://localhost:5173`, with the demo application |
| `pnpm builder` | The builder at `http://localhost:5180`                           |

The viewer loads `public/app.json` by default. Pass another configuration with `?config=<url-to-app.json>`.

## The application configuration

`app.json` is validated by `@ignaciofagian/gisbuilder-config`.

| Section       | Purpose                                                           |
| ------------- | ----------------------------------------------------------------- |
| `app`         | Title, subtitle and logo                                          |
| `theme`       | Light, dark or system mode and brand colors                       |
| `layout`      | Layout theme, panel side and sizes, and how map buttons line up   |
| `map`         | Initial view, basemaps and map options                            |
| `layers`      | Operational layers with their sources, styling, labels and popups |
| `layerGroups` | Grouping of layers in the layer list                              |
| `widgets`     | Widget instances, their placement and their settings              |
| `auth`        | Portals and proxy for secured services                            |
| `i18n`        | Default and supported languages, and text overrides               |

Versioning:

- **`schemaVersion`.** It changes only on breaking changes to the contract. Additive, optional fields keep the current version. Older files are upgraded step by step when they are loaded.
- **Widget settings.** Each widget versions its own `config` (`widgets[].version`) and upgrades older settings itself, so widgets evolve without a new schema version. See [Versioning and migrations](docs/versioning.md).
- **JSON Schema.** It is generated at `packages/config/schema/app-config.schema.json`. Reference it from `$schema` for validation and completion in your editor.

## Viewer

### GisBuilder Lite

The viewer also builds as a single script for plain HTML pages, with no build step:

```html
<script type="module" src="https://cdn.example.com/gisbuilder/0.1.0/gisbuilder.js"></script>
<gisbuilder-app src="./app.json"></gisbuilder-app>
```

Build it with `pnpm --filter @ignaciofagian/gisbuilder-viewer build:lite`. See [GisBuilder Lite](packages/viewer/docs/lite.md) for inline configs, the JavaScript API, hosting and sizes.

### Layer sources

| Source             | Description                                                |
| ------------------ | ---------------------------------------------------------- |
| `arcgis-feature`   | ArcGIS feature services, with renderers, labels and popups |
| `arcgis-map-image` | ArcGIS map image services, including dynamic sub-layers    |
| `vector-style`     | MapLibre or Mapbox style documents and vector tiles        |
| `raster-tiles`     | XYZ and TMS raster tiles                                   |
| `wms`              | OGC Web Map Service                                        |
| `geojson`          | Inline or remote GeoJSON                                   |

### Widgets

| Group       | Widgets                                                               |
| ----------- | --------------------------------------------------------------------- |
| Navigation  | Zoom, Home, My Location, Scale Bar, Coordinates, Overview Map, Search |
| Map content | Legend, Layer List, Basemap Gallery, Bookmarks, Add Data, Swipe       |
| Analysis    | Query, Filter, Select, Measure, Attribute Table                       |
| Editing     | Draw, Edit                                                            |
| Output      | Print                                                                 |
| Application | About, Splash, Account                                                |

### Layout themes

| Theme         | Layout                                                             |
| ------------- | ------------------------------------------------------------------ |
| `foldable`    | Header with widget icons and a foldable panel docked at the side   |
| `launchpad`   | Floating title box, bottom anchor bar and several floating windows |
| `jewelry-box` | Header with a compact icon box and a docked panel                  |
| `tab`         | Header and a collapsible sidebar of tabs                           |
| `dart`        | Dock bar centered at the bottom and floating panels                |

## Builder

The builder edits an `app.json` and shows the result in a live preview of the real viewer.

**What you can edit**

- **Application:** information, layout theme and colors.
- **Widgets:** a palette to add and remove widgets, their placement and order, and settings forms generated from each widget's schema.
- **Map content:** operational layers, layer groups, basemaps and the initial view.

**Importing ArcGIS content**

ArcGIS web maps and Web AppBuilder apps are converted by [wab-to-gisbuilder](https://github.com/ignaciofagian/wab-to-gisbuilder), which runs in the browser as a Web Worker:

1. Clone wab-to-gisbuilder next to this repository and run `pnpm build` there. The builder serves its `dist/worker/converter-worker.js` and copies it into its own build. Set `GISBUILDER_WAB_CONVERTER` in `apps/builder/.env` if the file is elsewhere.
2. Optionally, for servers that block browser requests (CORS), start [wab-to-gisbuilder-service](https://github.com/ignaciofagian/wab-to-gisbuilder-service) and set its address:

   ```sh
   GISBUILDER_WAB_IMPORT_URL=http://127.0.0.1:5190/import
   ```

   When the browser cannot reach a server, the builder retries through the service. The migration report says where each conversion ran.

The import actions are hidden when neither is available.

## Self-hosting

One Docker image runs the builder, keeps a library of apps and publishes them, so a team can build and host its map apps on its own server.

| Address       | What it serves                           | Access                     |
| ------------- | ---------------------------------------- | -------------------------- |
| `/`           | The builder, with the list of saved apps | User name and password     |
| `/apps/`      | A list of the published apps             | Public (can be turned off) |
| `/apps/<id>/` | A published app                          | Public                     |

From the builder, each app can be:

- **saved** on the server as you edit it;
- **published** at `/apps/<id>/` on the same server, and unpublished again;
- **downloaded** as a website (`.zip` with the viewer and `app.json`) to put on any other web server, or as its `app.json` alone.

### Running it

Clone [wab-to-gisbuilder](https://github.com/ignaciofagian/wab-to-gisbuilder) next to this repository so the image can import Web AppBuilder apps in the browser, then:

```sh
cp .env.example .env    # set GISBUILDER_PASSWORD
docker compose up -d --build
```

The builder is then on `http://localhost:8080/`. Apps are stored in the `gisbuilder-data` volume (`/data` in the container); back it up like any other data volume.

The import service, for Web AppBuilder apps whose servers block browser requests, is optional. Clone [wab-to-gisbuilder-service](https://github.com/ignaciofagian/wab-to-gisbuilder-service) next to this repository, set `GISBUILDER_WAB_IMPORT_URL=http://import:5190/import` in `.env`, and start it with the `import` profile:

```sh
docker compose --profile import up -d --build
```

Without Docker, build the workspace and run the server with Node.js:

```sh
pnpm install && pnpm build
GISBUILDER_PASSWORD=change-me pnpm --filter @ignaciofagian/gisbuilder-server start
```

### Settings

| Variable                    | Default | Description                                                 |
| --------------------------- | ------- | ----------------------------------------------------------- |
| `GISBUILDER_PASSWORD`       | (none)  | Password for the builder. Without it, anyone can edit apps. |
| `GISBUILDER_USERNAME`       | `admin` | User name for the builder                                   |
| `PORT`                      | `8080`  | Port the server listens on                                  |
| `GISBUILDER_DATA_DIR`       | `/data` | Where apps are stored (`./data` without Docker)             |
| `GISBUILDER_WAB_IMPORT_URL` | (none)  | Import service, for example `http://import:5190/import`     |
| `GISBUILDER_LIST_APPS`      | `true`  | List published apps at `/apps/`                             |

### In production

- Put the server behind a reverse proxy with HTTPS (Caddy, nginx, Traefik). The builder password travels with every request and must not cross the network in clear text.
- The server can also run under a sub-path of the proxy, as long as the proxy strips the prefix: every link the builder and the viewer use is relative.
- Published apps are static: the viewer and `app.json`. Layers come straight from their services, so those services must allow requests from the server's address (CORS), as they would for any web map.

## Development

| Command          | Description                    |
| ---------------- | ------------------------------ |
| `pnpm build`     | Build every package            |
| `pnpm test`      | Run the test suite with Vitest |
| `pnpm typecheck` | Type-check every package       |
| `pnpm lint`      | Lint with ESLint               |
| `pnpm format`    | Format with Prettier           |
| `pnpm check`     | Typecheck, lint and test       |

## Project status

GisBuilder is in **beta**: it is in active development and has not reached a stable release. The configuration format is versioned (0.x until 1.0). Breaking changes can still happen before 1.0; they are announced and come with a migration path.

Bug reports are welcome, especially Web AppBuilder apps that do not convert or display correctly. Please include the app or service URL when it is public.

## License

Copyright (C) 2026 Ignacio Fagian.

GisBuilder is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License, version 3, as published by the Free Software Foundation. See [LICENSE](LICENSE).

Commercial licenses, hosting, support and custom development are available for organizations that need them. Contact the copyright holder for details.

ArcGIS and Web AppBuilder are trademarks of Esri. GisBuilder is independent and is not affiliated with, sponsored by or endorsed by Esri.
