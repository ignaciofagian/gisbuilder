import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { zip, type Zippable } from 'fflate';

/**
 * Files of the built viewer that are not part of an exported site: its sample
 * `app.json`, the sample apps under `apps/` and source maps.
 */
function isExcluded(path: string): boolean {
  return path === 'app.json' || path.startsWith('apps/') || path.endsWith('.map');
}

async function listFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
    .filter((path) => !isExcluded(path))
    .sort();
}

/**
 * A static site for one app: the built viewer plus the app's `app.json`, in a
 * zip with one top folder, ready to unpack on any web server.
 */
export async function exportSite(viewerDir: string, document: unknown, folder: string): Promise<Uint8Array> {
  const files: Zippable = {};
  for (const path of await listFiles(viewerDir)) {
    files[`${folder}/${path}`] = await readFile(join(viewerDir, path));
  }
  files[`${folder}/app.json`] = new TextEncoder().encode(`${JSON.stringify(document, null, 2)}\n`);
  return new Promise((resolve, reject) =>
    zip(files, { level: 6 }, (error, data) => (error ? reject(error) : resolve(data))),
  );
}
