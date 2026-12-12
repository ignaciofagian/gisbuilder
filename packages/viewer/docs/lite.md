# GisBuilder Lite

GisBuilder Lite is the viewer as a single script for plain HTML pages. A page
needs one `<script>` tag and an app config (`app.json`, as the builder
exports it). There is no build step and no server code.

Lite contains the viewer only. The builder, the server and the Web AppBuilder
converter are not part of it.

## Usage

### A page and its app.json

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Rivers</title>
    <script
      type="module"
      src="https://cdn.jsdelivr.net/npm/@ignaciofagian/gisbuilder-viewer@0.1.0/gisbuilder.js"
    ></script>
  </head>
  <body style="margin: 0; height: 100vh">
    <gisbuilder-app src="./app.json"></gisbuilder-app>
  </body>
</html>
```

Without `src`, the element loads `./app.json` next to the page. The URL may
point to another site if that site allows it (CORS).

### Everything in one file

The config can go inside the element, which makes a single HTML file that can
be sent or hosted anywhere:

```html
<gisbuilder-app>
  <script type="application/json">
    { "schemaVersion": 1, "app": { "title": "Rivers" }, "map": { ... } }
  </script>
</gisbuilder-app>
```

### From JavaScript

```html
<div id="map" style="height: 100vh"></div>
<script type="module">
  import { mount } from 'https://cdn.jsdelivr.net/npm/@ignaciofagian/gisbuilder-viewer@0.1.0/gisbuilder.js';

  const viewer = mount(document.getElementById('map'), { config: './maps/rivers.json' });
  // Later: viewer.unmount();
</script>
```

`config` takes a URL or the config object itself.

## What the script does

- It adds `gisbuilder.css`, from next to itself, unless the page already links it.
- It downloads widgets, icons and MapLibre's worker from next to itself the
  first time they are needed. Print, drawing, editing, data import and the
  attribute table cost nothing until they are opened.
- It upgrades configs written for older versions, as the full viewer does.

Pin the version in the URL. A newer viewer reads older configs, but an
unpinned URL can change what a published page looks like.

## Layout

The element fills the box the page gives it. In the examples, that is the
whole page.

The viewer sets its theme, colors and language on the page itself, and its
base styles apply to the whole page. It is meant to own the page. To show an
app inside a page with other content, put the lite page in an `<iframe>`:

```html
<iframe src="/maps/rivers.html" style="width: 100%; height: 480px; border: 0"></iframe>
```

## Hosting

`pnpm --filter @ignaciofagian/gisbuilder-viewer build:lite` writes the files
to `packages/viewer/dist-lite/`:

| File             | Purpose                                           |
| ---------------- | ------------------------------------------------- |
| `gisbuilder.js`  | The entry point: `<gisbuilder-app>` and `mount()` |
| `gisbuilder.css` | Styles, linked by the script                      |
| `chunks/`        | Code loaded on demand: MapLibre, widgets, icons   |
| `assets/`        | MapLibre's worker                                 |

Serve the folder as it is, from a CDN or from the site. The files only
reference each other by relative URLs. When the script comes from another
origin, the server must send `Access-Control-Allow-Origin` (public CDNs such
as jsDelivr and unpkg do). MapLibre then starts its worker through a blob URL:
a Content Security Policy needs `worker-src blob:`.

## Publishing

`build:lite` also writes a `package.json`, the npm README (`lite-package/README.md`)
and the license into `dist-lite/`, so the folder is the npm package
`@ignaciofagian/gisbuilder-viewer`, with the version of `packages/viewer/package.json`.
The workspace package itself stays private.

To release a version:

1. Set `version` in `packages/viewer/package.json` and commit it.
2. Build and check the contents:

   ```sh
   pnpm --filter @ignaciofagian/gisbuilder-viewer build:lite
   npm pack ./packages/viewer/dist-lite --dry-run
   ```

3. Publish, signed in to npm (`npm login`):

   ```sh
   npm publish ./packages/viewer/dist-lite --access public
   ```

4. Tag the commit: `git tag viewer-v<version>`.

A published version cannot be replaced: fix forward with a new version.
jsDelivr and unpkg serve a version a few minutes after it is published.

## Size

Measured for 0.1.0, gzip-compressed, on first load:

| Part                                                           | Size         |
| -------------------------------------------------------------- | ------------ |
| Script and the code it needs to show a map (MapLibre included) | about 620 KB |
| MapLibre's worker, loaded in parallel                          | about 150 KB |
| Stylesheet                                                     | about 23 KB  |

MapLibre is about half of the script. Browsers cache every file, and with a
shared CDN URL the cache is shared by every app that uses the same version.
