import { AuthSchema } from '@ignaciofagian/gisbuilder-config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthManager, type SignInPrompt } from './auth-manager';
import { httpFetch, isAuthFailure, setNetworkInterceptor } from './network';
import { hasUrlPrefix, proxyFor, serverRootOf, withTokenParam } from './url-rules';

describe('url rules', () => {
  it('matches URL prefixes only at a host or path boundary', () => {
    expect(hasUrlPrefix('https://Services.arcgis.com/x/arcgis/rest', 'https://services.arcgis.com')).toBe(
      true,
    );
    expect(hasUrlPrefix('https://host/arcgis?f=json', 'https://host/arcgis/')).toBe(true);
    expect(hasUrlPrefix('https://services.arcgis.com.evil.net/x', 'https://services.arcgis.com')).toBe(false);
    expect(hasUrlPrefix('https://host/arcgis-other/rest', 'https://host/arcgis')).toBe(false);
  });

  it('finds the ArcGIS site root of service and portal URLs', () => {
    expect(serverRootOf('https://GIS.example.com/arcgis/rest/services/A/MapServer/0')).toBe(
      'https://gis.example.com/arcgis',
    );
    expect(serverRootOf('https://gis.example.com/portal/sharing/rest/content/items/1')).toBe(
      'https://gis.example.com/portal',
    );
    expect(serverRootOf('https://tile.openstreetmap.org/1/0/0.png')).toBeNull();
  });

  it('adds tokens without touching tile placeholders and replaces old tokens', () => {
    expect(
      withTokenParam(
        'https://h/arcgis/rest/services/A/MapServer/export?f=image&bbox={bbox-epsg-3857}',
        'abc',
      ),
    ).toBe('https://h/arcgis/rest/services/A/MapServer/export?f=image&bbox={bbox-epsg-3857}&token=abc');
    expect(withTokenParam('https://h/arcgis/rest/info?token=old&f=json', 'new')).toBe(
      'https://h/arcgis/rest/info?f=json&token=new',
    );
    expect(withTokenParam('https://h/arcgis/rest/info', 'a b')).toBe(
      'https://h/arcgis/rest/info?token=a%20b',
    );
  });

  it('applies resource-proxy rules, longest prefix first', () => {
    const proxy = {
      url: '/proxy',
      alwaysUseProxy: false,
      rules: [
        { urlPrefix: 'https://gis.example.com/arcgis' },
        { urlPrefix: 'https://gis.example.com/arcgis/rest/services/Secure', proxyUrl: '/secure-proxy' },
      ],
    };
    expect(proxyFor('https://gis.example.com/arcgis/rest/services/Public/MapServer', proxy)).toBe('/proxy');
    expect(proxyFor('https://gis.example.com/arcgis/rest/services/Secure/MapServer', proxy)).toBe(
      '/secure-proxy',
    );
    expect(proxyFor('https://other.example.com/arcgis/rest/services', proxy)).toBeUndefined();
    expect(proxyFor('https://other.example.com/x', { ...proxy, alwaysUseProxy: true })).toBe('/proxy');
  });
});

describe('isAuthFailure', () => {
  it('detects HTTP and ArcGIS JSON token errors', async () => {
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } });
    expect(await isAuthFailure(new Response('', { status: 401 }))).toBe(true);
    expect(await isAuthFailure(json({ error: { code: 499, message: 'Token Required' } }))).toBe(true);
    expect(await isAuthFailure(json({ error: { code: 400 } }))).toBe(false);
    expect(await isAuthFailure(json({ features: [] }))).toBe(false);
  });
});

describe('AuthManager', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const json = (body: unknown) =>
    Promise.resolve(new Response(JSON.stringify(body), { headers: { 'content-type': 'application/json' } }));

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    sessionStorage.clear();
  });
  afterEach(() => {
    setNetworkInterceptor(null);
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('sends API keys only to their URL prefixes', async () => {
    const manager = new AuthManager({ request: () => Promise.resolve(false) });
    await manager.configure(
      AuthSchema.parse({ apiKeys: [{ key: 'KEY', urlPrefixes: ['https://basemaps-api.arcgis.com/'] }] }),
    );
    expect(
      manager.transform('https://basemaps-api.arcgis.com/arcgis/rest/services/styles/v2/x').url,
    ).toContain('token=KEY');
    expect(manager.transform('https://evil.example.com/arcgis/rest/services/x').url).not.toContain('token=');
    expect((await manager.prepare('https://evil.example.com/arcgis/rest/services/x')).url).not.toContain(
      'token=',
    );
  });

  it('never sends tokens through a proxy', async () => {
    const manager = new AuthManager({ request: () => Promise.resolve(false) });
    await manager.configure(
      AuthSchema.parse({
        apiKeys: [{ key: 'KEY', urlPrefixes: ['https://gis.example.com/'] }],
        proxy: { url: '/proxy', rules: [{ urlPrefix: 'https://gis.example.com/arcgis' }] },
      }),
    );
    expect((await manager.prepare('https://gis.example.com/arcgis/rest/services/A/MapServer')).url).toBe(
      '/proxy?https://gis.example.com/arcgis/rest/services/A/MapServer',
    );
  });

  it('signs in to a stand-alone server on demand and retries the request', async () => {
    const root = 'https://gis.example.com/arcgis';
    const prompt: SignInPrompt = {
      request: vi.fn(async (target, actions) => {
        expect(target.kind).toBe('server');
        await actions.password('alice', 'secret');
        return true;
      }),
    };
    const manager = new AuthManager(prompt);
    await manager.configure(AuthSchema.parse({}));
    setNetworkInterceptor(manager);

    fetchMock.mockImplementation((input, init) => {
      const url = String(input);
      if (url === `${root}/rest/info?f=json`) {
        return json({
          authInfo: { isTokenBasedSecurity: true, tokenServicesUrl: `${root}/tokens/generateToken` },
        });
      }
      if (url === `${root}/tokens/generateToken`) {
        const body = init?.body as URLSearchParams;
        expect(body.get('username')).toBe('alice');
        return json({ token: 'T1', expires: Date.now() + 60_000 });
      }
      return url.includes('token=T1')
        ? json({ name: 'Secured layer' })
        : json({ error: { code: 499, message: 'Token Required' } });
    });

    const response = await httpFetch(`${root}/rest/services/Secure/MapServer/0?f=json`);
    expect(await response.json()).toEqual({ name: 'Secured layer' });
    expect(prompt.request).toHaveBeenCalledTimes(1);
    expect(manager.getSnapshot().sessions).toEqual([
      { id: root, label: 'gis.example.com', username: 'alice' },
    ]);
    // Tiles of the same server now get the token synchronously.
    expect(manager.transform(`${root}/rest/services/Secure/MapServer/tile/1/0/0`).url).toContain('token=T1');
    // ...and other servers do not.
    expect(
      manager.transform('https://other.example.com/arcgis/rest/services/A/MapServer/tile/1/0/0').url,
    ).not.toContain('token=');
  });

  it('does not ask again after the user cancels', async () => {
    const prompt: SignInPrompt = { request: vi.fn(() => Promise.resolve(false)) };
    const manager = new AuthManager(prompt);
    await manager.configure(
      AuthSchema.parse({
        servers: [
          {
            url: 'https://gis.example.com/arcgis',
            tokenServiceUrl: 'https://gis.example.com/arcgis/tokens/generateToken',
          },
        ],
      }),
    );
    expect(await manager.recover('https://gis.example.com/arcgis/rest/services/A/MapServer')).toBe(false);
    expect(await manager.recover('https://gis.example.com/arcgis/rest/services/B/MapServer')).toBe(false);
    expect(prompt.request).toHaveBeenCalledTimes(1);
  });

  it('rejects non-https portals and servers in the config', () => {
    expect(AuthSchema.safeParse({ portals: [{ url: 'http://gis.example.com/portal' }] }).success).toBe(false);
  });
});
