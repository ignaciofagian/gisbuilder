import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGisBuilderServer, type ServerOptions } from './server.ts';

const APP = {
  schemaVersion: 1,
  app: { title: 'Ríos del Uruguay' },
  map: {
    initialView: { center: [-56, -32], zoom: 6 },
    basemaps: [
      {
        id: 'osm',
        title: 'OSM',
        source: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'] },
      },
    ],
    activeBasemapId: 'osm',
  },
};

let root: string;
let server: Server | undefined;
let base: string;

async function start(overrides: Partial<ServerOptions> = {}): Promise<void> {
  server = createGisBuilderServer({
    builderDir: join(root, 'builder'),
    viewerDir: join(root, 'viewer'),
    dataDir: join(root, 'data'),
    ...overrides,
  });
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${(server!.address() as AddressInfo).port}`;
}

const write = { 'Content-Type': 'application/json', 'X-GisBuilder': '1' };

async function createApp(document: unknown = APP): Promise<string> {
  const response = await fetch(`${base}/api/apps`, {
    method: 'POST',
    headers: write,
    body: JSON.stringify({ document }),
  });
  expect(response.status).toBe(201);
  return ((await response.json()) as { meta: { id: string } }).meta.id;
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'gisbuilder-server-'));
  await mkdir(join(root, 'builder'), { recursive: true });
  await mkdir(join(root, 'viewer/assets'), { recursive: true });
  await mkdir(join(root, 'viewer/apps/sample'), { recursive: true });
  await writeFile(join(root, 'builder/index.html'), '<title>builder</title>');
  await writeFile(join(root, 'viewer/index.html'), '<title>viewer</title>');
  await writeFile(join(root, 'viewer/assets/index-abc.js'), 'console.log(1)');
  await writeFile(join(root, 'viewer/app.json'), '{"sample":true}');
  await writeFile(join(root, 'viewer/apps/sample/app.json'), '{}');
});

afterEach(async () => {
  await new Promise((resolve) => (server ? server.close(resolve) : resolve(undefined)));
  server = undefined;
  await rm(root, { recursive: true, force: true });
});

describe('app library', () => {
  it('creates, lists, saves and deletes apps', async () => {
    await start();
    const id = await createApp();
    expect(id).toBe('rios-del-uruguay');
    expect(await createApp()).toBe('rios-del-uruguay-2');

    const renamed = { ...APP, app: { title: 'Renamed' } };
    const saved = await fetch(`${base}/api/apps/${id}`, {
      method: 'PUT',
      headers: write,
      body: JSON.stringify({ document: renamed }),
    });
    expect(saved.status).toBe(200);
    const read = (await (await fetch(`${base}/api/apps/${id}`)).json()) as {
      meta: { title: string };
      document: unknown;
    };
    expect(read.meta.title).toBe('Renamed');
    expect(read.document).toEqual(renamed);

    const list = (await (await fetch(`${base}/api/apps`)).json()) as { apps: { id: string }[] };
    expect(list.apps.map((app) => app.id).sort()).toEqual(['rios-del-uruguay', 'rios-del-uruguay-2']);

    expect((await fetch(`${base}/api/apps/${id}`, { method: 'DELETE', headers: write })).status).toBe(200);
    expect((await fetch(`${base}/api/apps/${id}`)).status).toBe(404);
  });

  it('refuses changes without the X-GisBuilder header', async () => {
    await start();
    const response = await fetch(`${base}/api/apps`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document: APP }),
    });
    expect(response.status).toBe(403);
  });

  it('rejects ids that are not slugs', async () => {
    await start();
    expect((await fetch(`${base}/api/apps/..%2F..%2Fetc`)).status).toBe(404);
    expect((await fetch(`${base}/api/apps/Upper`)).status).toBe(404);
  });
});

describe('publishing', () => {
  it('serves published apps with the shared viewer and hides unpublished ones', async () => {
    await start();
    const id = await createApp();
    expect((await fetch(`${base}/apps/${id}/`)).status).toBe(404);

    const published = await fetch(`${base}/api/apps/${id}/publish`, { method: 'POST', headers: write });
    expect(published.status).toBe(200);

    const redirect = await fetch(`${base}/apps/${id}`, { redirect: 'manual' });
    expect(redirect.status).toBe(301);
    expect(await (await fetch(`${base}/apps/${id}/`)).text()).toContain('viewer');
    expect(await (await fetch(`${base}/apps/${id}/app.json`)).json()).toEqual(APP);
    const asset = await fetch(`${base}/apps/${id}/assets/index-abc.js`);
    expect(asset.headers.get('cache-control')).toContain('immutable');
    expect((await fetch(`${base}/apps/${id}/apps/sample/app.json`)).status).toBe(404);
    expect((await fetch(`${base}/apps/${id}/../../data/apps/${id}/draft.json`)).status).toBe(404);

    expect(await (await fetch(`${base}/apps/`)).text()).toContain('Ríos del Uruguay');

    await fetch(`${base}/api/apps/${id}/publish`, { method: 'DELETE', headers: write });
    expect((await fetch(`${base}/apps/${id}/`)).status).toBe(404);
  });

  it('refuses to publish an invalid app', async () => {
    await start();
    const id = await createApp({ app: { title: 'Broken' }, map: 'nope' });
    const response = await fetch(`${base}/api/apps/${id}/publish`, { method: 'POST', headers: write });
    expect(response.status).toBe(422);
    expect(((await response.json()) as { issues: string[] }).issues.length).toBeGreaterThan(0);
  });

  it('exports a static site without the viewer samples', async () => {
    await start();
    const id = await createApp();
    const response = await fetch(`${base}/api/apps/${id}/export`);
    expect(response.headers.get('content-type')).toBe('application/zip');
    const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual([
      `${id}/app.json`,
      `${id}/assets/index-abc.js`,
      `${id}/index.html`,
    ]);
    expect(JSON.parse(new TextDecoder().decode(files[`${id}/app.json`]))).toEqual(APP);
  });
});

describe('sign-in', () => {
  const credentials = { username: 'admin', password: 's3cret' };
  const basic = (user: string, password: string) => ({
    Authorization: `Basic ${Buffer.from(`${user}:${password}`).toString('base64')}`,
  });

  it('protects the builder and the API but not published apps', async () => {
    await start({ credentials });
    const denied = await fetch(`${base}/`);
    expect(denied.status).toBe(401);
    expect(denied.headers.get('www-authenticate')).toContain('Basic');
    expect((await fetch(`${base}/api/apps`, { headers: basic('admin', 'wrong') })).status).toBe(401);
    expect((await fetch(`${base}/`, { headers: basic('admin', 's3cret') })).status).toBe(200);
    expect((await fetch(`${base}/apps/`)).status).toBe(200);
    expect((await fetch(`${base}/healthz`)).status).toBe(200);
  });
});

describe('capabilities', () => {
  it('reports the app library and the available importers', async () => {
    await start({ importUrl: 'http://127.0.0.1:1/import' });
    const body = await (await fetch(`${base}/api/capabilities`)).json();
    expect(body).toEqual({
      webMapImport: true,
      browserImport: false,
      serviceImport: true,
      appLibrary: true,
      serverVersion: expect.stringMatching(/^\d+\.\d+\.\d+/),
    });
  });
});
