# GisBuilder Viewer

A web map viewer for plain HTML pages, built on MapLibre GL. One `<script>`
tag and an app config (`app.json`, as the GisBuilder builder exports it) are
enough: there is no build step and no server code.

This package contains the built viewer only: no builder, server or Web
AppBuilder converter.

## Usage

Load the script from a CDN and pin the version:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Rivers</title>
    <script
      type="module"
      src="https://cdn.jsdelivr.net/npm/@ignaciofagian/gisbuilder-viewer@__VERSION__/gisbuilder.js"
    ></script>
  </head>
  <body style="margin: 0; height: 100vh">
    <gisbuilder-app src="./app.json"></gisbuilder-app>
  </body>
</html>
```

The same files are on unpkg:
`https://unpkg.com/@ignaciofagian/gisbuilder-viewer@__VERSION__/gisbuilder.js`.

Without `src`, the element loads `./app.json` next to the page. The config can
also go inside the element, which makes a single file that can be sent or
hosted anywhere:

```html
<gisbuilder-app>
  <script type="application/json">
    { "schemaVersion": 1, "app": { "title": "Rivers" }, "map": { ... } }
  </script>
</gisbuilder-app>
```

From JavaScript:

```js
import { mount } from 'https://cdn.jsdelivr.net/npm/@ignaciofagian/gisbuilder-viewer@__VERSION__/gisbuilder.js';

const viewer = mount(document.getElementById('map'), { config: './maps/rivers.json' });
// Later: viewer.unmount();
```

`config` takes a URL or the config object itself.

## Notes

- The script links `gisbuilder.css` from next to itself, and loads widgets,
  icons and the MapLibre worker from next to itself when they are first needed.
- The viewer is meant to own the page. To show a map inside a page with other
  content, put the viewer page in an `<iframe>`.
- With a Content Security Policy, allow `worker-src blob:`: MapLibre starts its
  worker through a blob URL when the script comes from another origin.
- To host the files yourself, copy this package's folder as it is. The files
  reference each other by relative URLs.

## License

AGPL-3.0-only. See `LICENSE`.
