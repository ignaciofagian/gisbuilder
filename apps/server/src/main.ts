import { resolve } from 'node:path';
import { createGisBuilderServer } from './server.ts';

/**
 * Starts the self-hosted server. Settings come from the environment:
 *
 *   PORT                        port to listen on (default 8080)
 *   HOST                        interface to listen on (default 0.0.0.0)
 *   GISBUILDER_DATA_DIR         where apps are stored (default ./data)
 *   GISBUILDER_BUILDER_DIR      built builder (default ../builder/dist)
 *   GISBUILDER_VIEWER_DIR       built viewer (default ../../packages/viewer/dist)
 *   GISBUILDER_USERNAME         user name for the builder (default admin)
 *   GISBUILDER_PASSWORD         password for the builder; without it anyone can edit
 *   GISBUILDER_WAB_IMPORT_URL   import service, e.g. http://import:5190/import
 *   GISBUILDER_LIST_APPS        list published apps at /apps/ (default true)
 */
const env = process.env;
const here = import.meta.dirname;
const port = Number(env.PORT ?? 8080);
const host = env.HOST ?? '0.0.0.0';
const password = env.GISBUILDER_PASSWORD ?? '';

const server = createGisBuilderServer({
  builderDir: resolve(env.GISBUILDER_BUILDER_DIR ?? resolve(here, '../../builder/dist')),
  viewerDir: resolve(env.GISBUILDER_VIEWER_DIR ?? resolve(here, '../../../packages/viewer/dist')),
  dataDir: resolve(env.GISBUILDER_DATA_DIR ?? 'data'),
  ...(password ? { credentials: { username: env.GISBUILDER_USERNAME || 'admin', password } } : {}),
  ...(env.GISBUILDER_WAB_IMPORT_URL ? { importUrl: env.GISBUILDER_WAB_IMPORT_URL } : {}),
  listPublishedApps: env.GISBUILDER_LIST_APPS !== 'false',
  log: (line) => process.stdout.write(`${new Date().toISOString()} ${line}\n`),
});

server.listen(port, host, () => {
  process.stdout.write(`GisBuilder on http://${host === '0.0.0.0' ? 'localhost' : host}:${port}/\n`);
  if (!password) {
    process.stdout.write(
      'Warning: GISBUILDER_PASSWORD is not set, so anyone who can reach this server can edit and publish apps.\n',
    );
  }
});

const stop = (): void => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
