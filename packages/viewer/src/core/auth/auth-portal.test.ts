import { AuthSchema } from '@ignaciofagian/gisbuilder-config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthManager, type SignInPrompt } from './auth-manager';

const STORAGE_KEY = 'gisbuilder.auth.v2:/';
const PORTAL = 'https://gis.example.com/portal';
const HOUR = 60 * 60_000;

const fetchMock = vi.fn<typeof fetch>();
const json = (body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }));
const noPrompt: SignInPrompt = { request: () => Promise.resolve(false) };

/** Saves a portal session the way the manager stores it, so `configure` restores it. */
function storeSession(portal: string, token: string): void {
  const identity = {
    type: 'ArcGISIdentityManager',
    username: 'alice',
    token,
    tokenExpires: new Date(Date.now() + HOUR).toISOString(),
    portal: `${portal}/sharing/rest`,
  };
  sessionStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ identities: [JSON.stringify(identity)], servers: {} }),
  );
}

/** URLs and bodies of every request that carried `token`. */
function requestsWith(token: string): string[] {
  return fetchMock.mock.calls
    .filter(([input, init]) => `${String(input)} ${String(init?.body ?? '')}`.includes(token))
    .map(([input]) => String(input));
}

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe('AuthManager portal sessions', () => {
  it('sends an ArcGIS Online token only to arcgis.com hosts over HTTPS', async () => {
    storeSession('https://www.arcgis.com', 'AGO');
    const manager = new AuthManager(noPrompt);
    await manager.configure(AuthSchema.parse({}));

    expect(
      (await manager.prepare('https://services.arcgis.com/x/arcgis/rest/services/A/FeatureServer/0')).url,
    ).toContain('token=AGO');
    for (const url of [
      'https://evil.example/x.arcgis.com/rest/services/A/FeatureServer/0',
      'https://evil.example/arcgis/rest/services/A/FeatureServer/0?r=www.arcgis.com/',
      'https://arcgis.com.evil.example/arcgis/rest/services/A/FeatureServer/0',
      'http://services.arcgis.com/x/arcgis/rest/services/A/FeatureServer/0',
    ]) {
      expect((await manager.prepare(url)).url, url).not.toContain('token=');
    }
  });

  it('sends a portal token only to the portal itself', async () => {
    storeSession(PORTAL, 'P');
    fetchMock.mockImplementation(() => json({}));
    const manager = new AuthManager(noPrompt);
    await manager.configure(AuthSchema.parse({}));

    expect((await manager.prepare(`${PORTAL}/sharing/rest/content/items/1`)).url).toContain('token=P');
    for (const url of [
      'https://gisXexample.com/portal/sharing/rest/content/items/1',
      `https://evil.example/arcgis/rest/services/A/MapServer?u=${PORTAL}/sharing/rest`,
    ]) {
      expect((await manager.prepare(url)).url, url).not.toContain('token=');
    }
    expect(requestsWith('P')).toEqual([]);
  });

  it('gets server tokens from the portal for servers that name it as their owner', async () => {
    storeSession(PORTAL, 'P');
    const server = 'https://gis.example.com/server';
    fetchMock.mockImplementation((input, init) => {
      const url = String(input);
      if (url === `${server}/rest/info?f=json`) return json({ owningSystemUrl: `${PORTAL}/` });
      if (url === `${PORTAL}/sharing/rest/generateToken`) {
        const body = init?.body as URLSearchParams;
        expect(body.get('token')).toBe('P');
        expect(body.get('serverUrl')).toBe(server);
        return json({ token: 'S', expires: Date.now() + HOUR });
      }
      return json({});
    });
    const manager = new AuthManager(noPrompt);
    await manager.configure(AuthSchema.parse({}));

    expect((await manager.prepare(`${server}/rest/services/A/MapServer`)).url).toContain('token=S');
    // Cached for tiles and later requests.
    expect(manager.transform(`${server}/rest/services/A/MapServer/tile/1/0/0`).url).toContain('token=S');
    expect(requestsWith('P')).toEqual([`${PORTAL}/sharing/rest/generateToken`]);
  });

  it('gives no token to a server that claims another or a loose owner', async () => {
    storeSession(PORTAL, 'P');
    const owners: Record<string, string> = {
      'https://evil.example.com/arcgis': 'https://evil.example.com/portal',
      'https://other.example.com/arcgis': '.',
      'https://third.example.com/arcgis': `${PORTAL}.evil.example.com`,
    };
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      const root = Object.keys(owners).find((candidate) => url.startsWith(candidate));
      return root ? json({ owningSystemUrl: owners[root] }) : json({});
    });
    const manager = new AuthManager(noPrompt);
    await manager.configure(AuthSchema.parse({}));

    for (const root of Object.keys(owners)) {
      expect((await manager.prepare(`${root}/rest/services/A/MapServer`)).url, root).not.toContain('token=');
    }
    expect(requestsWith('P')).toEqual([]);
  });
});

describe('AuthManager storage', () => {
  it('never stores the password of a portal sign-in', async () => {
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith('/generateToken')) return json({ token: 'P', expires: Date.now() + HOUR, ssl: true });
      if (url.includes('/community/self')) return json({ username: 'alice' });
      return json({});
    });
    const prompt: SignInPrompt = {
      request: async (_target, actions) => {
        await actions.password('alice', 'secret-password');
        return true;
      },
    };
    const manager = new AuthManager(prompt);
    await manager.configure(AuthSchema.parse({ portals: [{ url: PORTAL }] }));

    expect(await manager.signIn(PORTAL)).toBe(true);
    expect(manager.getSnapshot().sessions).toEqual([
      { id: PORTAL, label: 'gis.example.com', username: 'alice' },
    ]);
    const stored = sessionStorage.getItem(STORAGE_KEY);
    expect(stored).toContain('alice');
    expect(stored).not.toContain('secret-password');
    // The session still works without the password.
    expect((await manager.prepare(`${PORTAL}/sharing/rest/content/items/1`)).url).toContain('token=P');
  });

  it('removes sessions saved by older versions, which were shared by every app', async () => {
    localStorage.setItem('gisbuilder.auth.v1', '{"identities":[],"servers":{}}');
    sessionStorage.setItem('gisbuilder.auth.v1', '{"identities":[],"servers":{}}');
    await new AuthManager(noPrompt).configure(AuthSchema.parse({}));
    expect(localStorage.getItem('gisbuilder.auth.v1')).toBeNull();
    expect(sessionStorage.getItem('gisbuilder.auth.v1')).toBeNull();
  });
});

describe('AuthManager sign-in targets', () => {
  const server = 'https://gis.example.com/arcgis';
  const layer = `${server}/rest/services/A/MapServer`;

  function ownerSays(owner: string): void {
    fetchMock.mockImplementation((input) =>
      String(input) === `${server}/rest/info?f=json` ? json({ owningSystemUrl: owner }) : json({}),
    );
  }

  it('asks to sign in to an unconfigured owner on the server host', async () => {
    ownerSays(PORTAL);
    const request = vi.fn(() => Promise.resolve(false));
    const manager = new AuthManager({ request });
    await manager.configure(AuthSchema.parse({}));
    await manager.recover(layer);
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'portal', portalUrl: PORTAL }),
      expect.anything(),
    );
  });

  it('does not send credentials to an owner on another host or over HTTP', async () => {
    for (const owner of ['https://evil.example.com/portal', 'http://gis.example.com/portal']) {
      ownerSays(owner);
      const request = vi.fn(() => Promise.resolve(true));
      const manager = new AuthManager({ request });
      await manager.configure(AuthSchema.parse({}));
      expect(await manager.recover(layer), owner).toBe(false);
      expect(request).not.toHaveBeenCalled();
    }
  });

  it('accepts an owner on another host when it is a configured portal', async () => {
    const other = 'https://portal.example.com/arcgis';
    ownerSays(`${other}/`);
    const request = vi.fn(() => Promise.resolve(false));
    const manager = new AuthManager({ request });
    await manager.configure(AuthSchema.parse({ portals: [{ url: other }] }));
    await manager.recover(layer);
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'portal', portalUrl: other }),
      expect.anything(),
    );
  });
});
