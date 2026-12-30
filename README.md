# GisBuilder

[![Latest release](https://img.shields.io/github/v/release/ignaciofagian/gisbuilder?sort=semver)](https://github.com/ignaciofagian/gisbuilder/releases)
[![CI](https://github.com/ignaciofagian/gisbuilder/actions/workflows/ci.yml/badge.svg)](https://github.com/ignaciofagian/gisbuilder/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/github/license/ignaciofagian/gisbuilder)](LICENSE)
[![GitHub stars](https://img.shields.io/github/stars/ignaciofagian/gisbuilder?style=flat)](https://github.com/ignaciofagian/gisbuilder/stargazers)
[![Live demo](https://img.shields.io/badge/demo-live-2257d6)](https://gisbuilder-landing.gisbuilder-landing.workers.dev/demos/restless-earth/)
[![Try the builder](https://img.shields.io/badge/builder-try%20online-2257d6)](https://gisbuilder-landing.gisbuilder-landing.workers.dev/builder/)
[![Built on MapLibre GL JS](https://img.shields.io/badge/built%20on-MapLibre%20GL%20JS-396cb2)](https://maplibre.org/)

> [!WARNING]
> **Beta.** GisBuilder is under active development. The `app.json` format may change before 1.0, and some Web AppBuilder widgets and ArcGIS features are only partly supported. Try it, report what breaks, and pin a version for production use.

GisBuilder is an open-source platform for building web GIS applications on [MapLibre GL JS](https://maplibre.org/) without writing code.

An application is described by a single, validated configuration file, `app.json`. That file sets the map, the basemaps, the operational layers, the widgets, the layout theme and the branding. The GisBuilder viewer renders the application from it, and the GisBuilder builder edits it visually with a live preview.

GisBuilder is designed as a modern successor to configuration-driven map application builders such as ArcGIS Web AppBuilder. Existing Web AppBuilder applications can be migrated with [wab-to-gisbuilder](https://github.com/ignaciofagian/wab-to-gisbuilder).

<p align="center">
  <img src="docs/images/viewer.webp" alt="Restless Earth, the GisBuilder demo: live earthquakes sized by magnitude and colored by depth, volcanoes and plate boundaries around the Pacific, in dark mode" width="900">
</p>

<p align="center">
  <a href="https://gisbuilder-landing.gisbuilder-landing.workers.dev/"><strong>Website</strong></a> &middot;
  <a href="https://gisbuilder-landing.gisbuilder-landing.workers.dev/demos/restless-earth/"><strong>Live demo</strong></a> &middot;
  <a href="https://gisbuilder-landing.gisbuilder-landing.workers.dev/builder/"><strong>Try the builder</strong></a> &middot;
  <a href="https://gisbuilder-landing.gisbuilder-landing.workers.dev/migrate/"><strong>Migrate a Web AppBuilder app</strong></a>
</p>

<p align="center">
  <a href="#getting-started">Getting started</a> &middot;
  <a href="#screenshots">Screenshots</a> &middot;
  <a href="#gisbuilder-lite">GisBuilder Lite</a> &middot;
  <a href="#self-hosting">Self-hosting</a> &middot;
  <a href="#documentation">Documentation</a>
</p>

## Try it online

No install needed:

|             | Link                                                                                                            | What you can do                                                                                                                                      |
| ----------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website     | [gisbuilder-landing.gisbuilder-landing.workers.dev](https://gisbuilder-landing.gisbuilder-landing.workers.dev/) | Product overview, services and contact ([Spanish](https://gisbuilder-landing.gisbuilder-landing.workers.dev/es/))                                    |
| Demo app    | [Restless Earth](https://gisbuilder-landing.gisbuilder-landing.workers.dev/demos/restless-earth/)               | Live USGS earthquakes, volcanoes and plate boundaries. Add `?layoutTheme=launchpad` or `?locale=es` to the link to change the layout or the language |
| Second demo | [Census explorer](https://gisbuilder-landing.gisbuilder-landing.workers.dev/demos/census/)                      | US states, counties and cities from ArcGIS services                                                                                                  |
| Builder     | [Open the builder](https://gisbuilder-landing.gisbuilder-landing.workers.dev/builder/)                          | Create an app or open an `app.json`, edit layers, widgets, layout and colors with a live preview, then download the `app.json`                       |
| Migration   | [Convert a Web AppBuilder app](https://gisbuilder-landing.gisbuilder-landing.workers.dev/migrate/)              | Paste the link of a public Web AppBuilder app or web map: get the migration report, a live preview, the `app.json`, and open it in the builder       |

Everything runs in the browser. Nothing you edit or convert is sent to a server; the builder keeps your draft in your browser until you download it.

## Contents

- [Try it online](#try-it-online)
- [Highlights](#highlights)
- [Screenshots](#screenshots)
- [Ways to deploy](#ways-to-deploy)
- [Repository layout](#repository-layout)
- [Requirements](#requirements)
- [Getting started](#getting-started)
- [The application configuration](#the-application-configuration)
- [Viewer](#viewer)
- [GisBuilder Lite](#gisbuilder-lite)
- [Builder](#builder)
- [Self-hosting](#self-hosting)
- [Development](#development)
- [Documentation](#documentation)
- [Releases](#releases)
- [Contributing](#contributing)
- [Support the project](#support-the-project)
- [Project status](#project-status)
- [License](#license)

## Highlights

- **Configuration-driven.** A whole application is one `app.json`, validated against a versioned schema that also ships as JSON Schema for editor support.
- **Open map stack.** Built on MapLibre GL JS:
  - vector and raster basemaps;
  - ArcGIS feature and map image services, drawn with their own renderers and legends;
  - WMS, GeoJSON and Mapbox/MapLibre styles.
- **Isolated widgets.** Every widget owns its folder, settings schema, translations and lifecycle, so widgets can be added without touching the core.
- **Layout themes.** Six themes cover the common web GIS layouts: a side panel, floating windows, a corner box, side tabs, a bottom dock and a dashboard grid.
- **Visual builder.**
  - Configure the application, layers, basemaps, widgets and theme with a live preview of the real viewer.
  - Import ArcGIS web maps and Web AppBuilder apps.
- **Embeddable.** GisBuilder Lite runs an app from a single `<script>` tag in any HTML page.
- **Self-hosted.** One Docker image runs the builder, keeps your apps and publishes them under `/apps/`.
- **Secured services.** OAuth 2.0 sign-in with PKCE against ArcGIS portals, and resource proxy support.
- **Internationalization.** The interface ships in English and Spanish.

## Screenshots

Every screenshot shows Restless Earth, the demo app in [`packages/viewer/public/app.json`](packages/viewer/public/app.json). It is one configuration file built on public services: live earthquakes from the USGS, volcanoes from the Smithsonian Global Volcanism Program, and plate boundaries and historical earthquakes from NOAA. Run `pnpm dev` to open it.

<table>
  <tr>
    <td width="50%">
      <img src="docs/images/builder.webp" alt="The builder showing the layout and color settings next to a live preview of the demo app">
      <p><strong>Builder.</strong> Layers, basemaps, widgets, layout and colors are edited in forms next to a live preview of the real viewer.</p>
    </td>
    <td width="50%">
      <img src="docs/images/attribute-table.webp" alt="Earthquakes around Japan with a popup open and the attribute table limited to the map extent">
      <p><strong>Popups and attribute table.</strong> Formatted popups, and a table with sorting, search, map-extent filtering, CSV export and server-side paging.</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/images/charts.webp" alt="The Andes in light mode with the side panel layout and a chart of volcanoes by country">
      <p><strong>Charts.</strong> Counts and statistics by category that follow the map extent, here in light mode with the side panel layout.</p>
    </td>
    <td width="50%">
      <img src="docs/images/time-slider.webp" alt="Indonesia over imagery with the time slider playing the earthquakes of the past weeks">
      <p><strong>Time slider.</strong> Plays time-aware ArcGIS layers step by step, over imagery with the floating windows layout.</p>
    </td>
  </tr>
  <tr>
    <td colspan="2">
      <img src="docs/images/layouts.webp" alt="The same app in four layouts: side panel, floating windows, header icons and side tabs">
      <p><strong>Layouts.</strong> The same app in four of the six layout themes, which reproduce the Web AppBuilder themes: side panel (Foldable), floating windows (Launchpad), header icons (Jewelry Box) and side tabs (Tab). Switch them in the builder or with <code>?layoutTheme=</code>.</p>
    </td>
  </tr>
</table>

## Ways to deploy

The same `app.json` runs in three ways. Choose by how much infrastructure you want to run.

| Option                              | What you run                                       | Best for                                                            |
| ----------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------- |
| [Self-hosted server](#self-hosting) | One Docker image: builder, app library, publishing | Teams that build and publish several apps on their own server       |
| Static website                      | The `.zip` the builder exports, on any web server  | Publishing one app on existing hosting, without a backend           |
| [GisBuilder Lite](#gisbuilder-lite) | One script and an `app.json`                       | Embedding a map in an existing site, CMS page or a single HTML file |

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
| Analysis    | Query, Filter, Select, Measure, Attribute Table, Chart, Time Slider   |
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
| `dashboard`   | The map and widget panels arranged in a grid                       |

## GisBuilder Lite

GisBuilder Lite is the viewer packaged as a single ES module for plain HTML pages. It renders any `app.json` the builder produces, with no build step, no framework and no server code. Use it to embed a map in an existing website, a CMS page or an intranet, or to ship an app as one self-contained HTML file.

Lite contains the viewer only. The builder, the server and the Web AppBuilder converter are not part of it.

**A page and its configuration**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Rivers</title>
    <script
      type="module"
      src="https://cdn.jsdelivr.net/npm/@ifagian/gisbuilder-viewer@0.2.1/gisbuilder.js"
    ></script>
  </head>
  <body style="margin: 0; height: 100vh">
    <gisbuilder-app src="./app.json"></gisbuilder-app>
  </body>
</html>
```

Without `src`, the element loads `./app.json` next to the page. The configuration can also go inline, inside a `<script type="application/json">` child, to produce a single file.

**From JavaScript**

```js
import { mount } from 'https://cdn.jsdelivr.net/npm/@ifagian/gisbuilder-viewer@0.2.1/gisbuilder.js';

const viewer = mount(document.getElementById('map'), { config: './maps/rivers.json' });
// Later: viewer.unmount();
```

`config` accepts a URL or a configuration object.

**How it loads**

- The first load is about 620 KB gzip-compressed, MapLibre GL JS included, plus its worker (about 150 KB) in parallel.
- Widgets such as print, drawing, editing, data import and the attribute table are downloaded only when they are opened.
- Configurations written for older versions are upgraded on load, as in the full viewer.

**Hosting**

Lite is published on npm as `@ifagian/gisbuilder-viewer`, so jsDelivr and unpkg serve it without any setup. To host it yourself, build it:

```sh
pnpm --filter @ignaciofagian/gisbuilder-viewer build:lite
```

The files are written to `packages/viewer/dist-lite/`. Serve that folder as it is. Either way, pin the version in the URL so that published pages do not change when a new version is released.

The viewer owns the page it runs in: it sets the theme, colors and language on the document. To place a map inside a page with other content, load the Lite page in an `<iframe>`.

See [GisBuilder Lite](packages/viewer/docs/lite.md) for the full reference: inline configurations, the JavaScript API, cross-origin hosting, Content Security Policy and sizes.

## Builder

The builder edits an `app.json` and shows the result in a live preview of the real viewer.

**What you can edit**

- **Application:** information, layout theme and colors.
- **Widgets:** a palette to add and remove widgets, their placement and order, and settings forms generated from each widget's schema.
- **Map content:** operational layers, layer groups, basemaps and the initial view.

**Importing ArcGIS content**

ArcGIS web maps and Web AppBuilder apps are converted by [wab-to-gisbuilder](https://github.com/ignaciofagian/wab-to-gisbuilder), which runs in the browser as a Web Worker:

1. Clone wab-to-gisbuilder next to this repository and run `pnpm build` there. The builder serves its `dist/worker/converter-worker.js` and copies it into its own build. Set `GISBUILDER_WAB_CONVERTER` in `apps/builder/.env` if the file is elsewhere.
2. Optionally, for servers that block browser requests (CORS), run an import service and set its address. The one made for GisBuilder, `wab-to-gisbuilder-service`, is not public yet:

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

The import service, for Web AppBuilder apps whose servers block browser requests, is optional, and its repository, `wab-to-gisbuilder-service`, is not public yet. With a copy of it next to this repository, set `GISBUILDER_WAB_IMPORT_URL=http://import:5190/import` in `.env`, and start it with the `import` profile:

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

| Command          | Description                                             |
| ---------------- | ------------------------------------------------------- |
| `pnpm build`     | Build every package                                     |
| `pnpm test`      | Run the test suite with Vitest                          |
| `pnpm typecheck` | Type-check every package                                |
| `pnpm lint`      | Lint with ESLint                                        |
| `pnpm format`    | Format with Prettier                                    |
| `pnpm check`     | Typecheck, lint and test                                |
| `pnpm verify`    | Build, then every check above: what runs before a merge |

## Documentation

| Document                                                     | Content                                                        |
| ------------------------------------------------------------ | -------------------------------------------------------------- |
| [Versioning and migrations](docs/versioning.md)              | How `app.json` and widget settings are versioned and upgraded  |
| [GisBuilder Lite](packages/viewer/docs/lite.md)              | Embedding the viewer in plain HTML pages                       |
| [Internationalization](packages/viewer/docs/i18n.md)         | Languages, translations and text overrides                     |
| [JSON Schema](packages/config/schema/app-config.schema.json) | The `app.json` contract, for editors and validation            |
| [Dependencies](docs/dependencies.md)                         | What the viewer depends on, why, and the rules for adding more |

## Releases

Every version is published on the [releases page](https://github.com/ignaciofagian/gisbuilder/releases) with its notes, and listed in the [changelog](CHANGELOG.md). Each release also carries GisBuilder Lite as a `.zip`, ready to unzip next to an `app.json`.

To hear about new versions, choose **Watch → Custom → Releases** at the top of the repository.

## Contributing

Issues and pull requests are welcome.

- **Bug reports.** Describe what you expected and what happened. For map content, include the `app.json` or the URL of the service or Web AppBuilder app when it is public.
- **Pull requests.** Keep each change focused, add tests for new behavior, and run `pnpm verify` before opening it. See [Contributing](CONTRIBUTING.md) for the whole flow. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).
- **New widgets.** Each widget lives in its own folder under `packages/viewer/src/widgets`, with its settings schema and translations. Existing widgets are the best reference.

## Support the project

GisBuilder is built and maintained by one developer. These help the most:

- **Star the repository.** Stars help other people looking for a Web AppBuilder alternative or an open web GIS builder find it.
- **Try your own Web AppBuilder app** in the [online migration tool](https://gisbuilder-landing.gisbuilder-landing.workers.dev/migrate/) and [report what does not convert well](https://github.com/ignaciofagian/gisbuilder/issues/new?template=wab_conversion.yml).
- **Share it** with people who maintain Web AppBuilder apps or build web maps.
- **Contribute a widget, a layer source or a translation.** See [Contributing](CONTRIBUTING.md).

For hosting, support, migrations or custom development, [get in touch](https://gisbuilder-landing.gisbuilder-landing.workers.dev/#contact).

## Project status

GisBuilder is in **beta**: it is in active development and has not reached a stable release. The configuration format is versioned (0.x until 1.0). Breaking changes can still happen before 1.0; they are announced and come with a migration path.

Bug reports are welcome, especially Web AppBuilder apps that do not convert or display correctly. Please include the app or service URL when it is public.

## License

Copyright (C) 2026 Ignacio Fagian.

GisBuilder is free software: you can redistribute it and/or modify it under the terms of the GNU Affero General Public License, version 3, as published by the Free Software Foundation. See [LICENSE](LICENSE).

Commercial licenses, hosting, support and custom development are available for organizations that need them. [Get in touch](https://gisbuilder-landing.gisbuilder-landing.workers.dev/#contact).

ArcGIS and Web AppBuilder are trademarks of Esri. GisBuilder is independent and is not affiliated with, sponsored by or endorsed by Esri.
