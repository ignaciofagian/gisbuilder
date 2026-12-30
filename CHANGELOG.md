# Changelog

All notable changes to GisBuilder are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/). Until 1.0, a minor version can change the `app.json` format; such changes come with an automatic migration (see [Versioning](docs/versioning.md)).

## [Unreleased]

### Fixed

- Opening a panel no longer covers an open popup: the map moves to keep it visible.
- Widgets that count, list or chart the features in view no longer cover the whole world when the map crosses the 180° meridian.
- Choosing another basemap while one is still loading always shows the last one chosen.
- Leaving the editor right after a change no longer loses it.
- Changes the server could not save are no longer shown as saved after a reload: they are saved when the draft is resumed, or kept as not saved if the app changed on the server since.
- The start page asks before a new, uploaded or imported app replaces a draft with unsaved work.
- Dates without a time no longer show one day early in time zones west of Greenwich.
- Date filters on GeoJSON layers with dates stored as ISO text no longer empty the map.
- Charts and indicators on GeoJSON layers use every feature, not only the first 5,000.
- Charts on ArcGIS layers count the features without a category instead of showing 0.
- Widgets no longer keep loading forever when a filter changes while their GeoJSON file is downloading.
- The CSV of a paged attribute table has every row that matches the search and the extent, not only the page on screen.
- Pressing Enter in the search box before its results arrive no longer goes to a result of the previous text, and a text cleared after picking it can be searched again.

## [0.2.1] - 2026-12-17

### Security

- Portal sign-ins with a username and password no longer keep the password: only the token is stored in the browser.
- Portal and ArcGIS Online tokens are only sent to the portal itself, to `arcgis.com` hosts over HTTPS and to servers federated with the portal. Server tokens for federated servers are requested from the portal, which a server can no longer redirect.
- A server can only send the user to sign in to a portal on its own host over HTTPS, or to a portal of the app's configuration.
- Signed-in sessions are saved per app: apps on one server no longer share them. Sessions saved by earlier versions are removed, so users sign in again once.

## [0.2.0] - 2026-12-12

### Added

- Indicator widget: a statistic of a layer shown as a big number, a gauge or a bar, like the number cards of a dashboard.
- Identify feedback, and popups sized to their content.
- Keyboard support in the search box.

### Changed

- Faster first render of the viewer, and responsive typing in the builder.
- Charts format dates, space out axis labels on long series and show up to 2000 entries.
- Dashboard, Dart and Tab layouts adapt to phones; dashboard cards can be narrower.
- The lite viewer is published on npm as `@ifagian/gisbuilder-viewer`.

### Fixed

- Polygon labels show once per feature instead of once per part and per tile.
- Widgets that count, list or chart features follow the layer filters.
- Closing the Time Slider shows all the data again.

## [0.1.0] - 2026-12-12

First public release. GisBuilder is in beta.

### Configuration

- `@ignaciofagian/gisbuilder-config`: the `app.json` contract as Zod schemas, TypeScript types and a generated JSON Schema.
- Versioned `app.json` and widget settings, upgraded step by step when a file is opened.

### Viewer

- Configuration-driven viewer on MapLibre GL JS, React, Tailwind CSS and shadcn/ui.
- Layer sources: ArcGIS feature services, ArcGIS map image services with dynamic sub-layers and symbology overrides, vector styles, raster tiles, WMS and GeoJSON.
- ArcGIS symbols and renderers drawn as MapLibre styles, with matching legends.
- Nested layer list with map service sub-layers, scale ranges and service legends.
- Widgets for navigation, map content, analysis, editing and output, including Search with several sources, Attribute Table with server paging, Query, Filter, Select, Measure, Chart, Time Slider, Swipe, Near Me, Info Summary, Draw, Edit, Print and Share.
- Six layout themes: Foldable, Launchpad, Jewelry Box, Tab, Dart and Dashboard.
- Widgets as buttons on the map, placed like Web AppBuilder on-screen widgets.
- Light, dark and system color modes. Interface in English and Spanish.
- OAuth 2.0 sign-in with PKCE against ArcGIS portals, and resource proxy support.
- Opens at the map view given in the page URL.

### GisBuilder Lite

- The viewer as a single ES module for plain HTML pages: `<gisbuilder-app src="app.json">` or `mount()`.

### Builder

- Visual builder for layers, basemaps, widgets, layout and colors, next to a live preview of the real viewer.
- Imports ArcGIS web maps and Web AppBuilder apps in the browser with [wab-to-gisbuilder](https://github.com/ignaciofagian/wab-to-gisbuilder), with its migration report. The import service is the fallback for servers that block the browser.
- Opens older apps and upgrades them to the current format.

### Server

- Self-hosted server in one Docker image: the builder, an app library, publishing under `/apps/` and export as a static site.

[Unreleased]: https://github.com/ignaciofagian/gisbuilder/compare/v0.2.1...HEAD
[0.2.1]: https://github.com/ignaciofagian/gisbuilder/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/ignaciofagian/gisbuilder/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/ignaciofagian/gisbuilder/releases/tag/v0.1.0
