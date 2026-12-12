# Dependencies

GisBuilder keeps its third-party code small, permissively licensed and loaded only when needed. This page lists what the viewer depends on and why, and the rules for adding more.

## Rules

1. **Prefer the platform and what is already here.** A few lines of our own code beat a package for a single helper (for example, the bounding box in `lib/geometry.ts`).
2. **Use a library for hard, well-specified problems.** File formats, geometry predicates, PDF generation, accessible UI primitives and authentication protocols are easy to get subtly wrong. A maintained library with tests is safer than our own version.
3. **Load heavy code on demand.** A widget's dependencies go in that widget's chunk; code used only after a user action (signing in, printing, reading a file) is imported dynamically.
4. **Permissive licenses only.** MIT, BSD, ISC, Apache-2.0 and similar, compatible with the AGPL. No copyleft or unlicensed runtime code.
5. **Justify additions.** A pull request that adds a dependency says what it replaces, its size and why our own code would not do.

Check with `pnpm audit --prod` (known vulnerabilities), `pnpm -r outdated` and `pnpm licenses list --prod`.

## Viewer runtime dependencies

| Package                                                                          | Used for                                                        | Loaded                        |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------------- |
| `maplibre-gl`                                                                    | The map                                                         | Always                        |
| `react`, `react-dom`                                                             | The interface                                                   | Always                        |
| `zustand`                                                                        | Viewer state                                                    | Always                        |
| `zod`                                                                            | Validating `app.json` and widget settings                       | Always                        |
| `i18next`, `react-i18next`                                                       | Translations                                                    | Always                        |
| `radix-ui`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react` | Accessible UI primitives, styling helpers and icons (shadcn/ui) | Always                        |
| `sonner`                                                                         | Notifications                                                   | Always                        |
| `dompurify`                                                                      | Sanitizing HTML from services and popups                        | Always                        |
| `@esri/arcgis-rest-request`                                                      | ArcGIS portal sign-in (see below)                               | On sign-in or session restore |
| `@tanstack/react-table`, `@tanstack/react-virtual`                               | Attribute table                                                 | With the widget               |
| `terra-draw`, `terra-draw-maplibre-gl-adapter`                                   | Drawing, measuring, editing and selecting shapes                | With the widgets              |
| `@turf/area`, `@turf/length`                                                     | Geodesic measurements                                           | With the Measure widget       |
| `@turf/boolean-intersects`                                                       | Spatial selection and filtering of client-side features         | With the widgets              |
| `@terraformer/arcgis`                                                            | Converting between GeoJSON and ArcGIS geometry when editing     | With the Edit widget          |
| `react-hook-form`, `@hookform/resolvers`                                         | Attribute forms when editing                                    | With the Edit widget          |
| `papaparse`, `shpjs`, `@tmcw/togeojson`                                          | Reading CSV, shapefile, KML and GPX files                       | With the Add data widget      |
| `jspdf`                                                                          | PDF export                                                      | With the Print widget         |

The server depends only on `fflate` (ZIP files for site exports), and the configuration package only on `zod`.

## ArcGIS sign-in

`@esri/arcgis-rest-request` is Esri's official client for the ArcGIS REST API. GisBuilder uses only its `ArcGISIdentityManager`, which handles:

- OAuth 2.0 sign-in with PKCE in a popup, and completing it on the callback page;
- portal sign-in with a username and password;
- tokens for servers federated with a portal, after checking that the server really trusts that portal (`owningSystemUrl`), so a portal token is never sent to an unrelated host;
- refreshing expired tokens and revoking them on sign-out;
- saving and restoring sessions.

Stand-alone ArcGIS Servers (`generateToken`), API keys and proxy rules are GisBuilder's own code (`core/auth`).

The identity manager stays a dependency on purpose. It implements security-sensitive protocols that change with ArcGIS releases, Esri maintains and tests it against ArcGIS Online and Enterprise, and it has only two small dependencies (`mitt`, `tslib`). It is downloaded only when someone signs in to a portal or a saved session is restored, so apps without sign-in never load it. Replacing it would save about 35 KB in that case and add code that is hard to test without real portals.
