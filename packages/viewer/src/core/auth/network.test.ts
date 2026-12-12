import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAvoidingStaleCors, resetStaleCorsOrigins, transformMapRequest } from './network';

const SERVICE = 'https://gis.example.com/arcgis/rest/services/A/MapServer?f=json';

afterEach(() => {
  vi.unstubAllGlobals();
  resetStaleCorsOrigins();
});

describe('fetchAvoidingStaleCors', () => {
  it('retries a failed cross-origin request bypassing the HTTP cache and remembers the origin', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchAvoidingStaleCors(SERVICE);
    expect(response.ok).toBe(true);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({ cache: 'reload' });

    await fetchAvoidingStaleCors('https://gis.example.com/arcgis/rest/services/B/MapServer');
    expect(fetchMock.mock.calls[2]?.[1]).toMatchObject({ cache: 'reload' });
    expect(transformMapRequest('https://gis.example.com/tile/1/2/3')).toEqual({
      url: 'https://gis.example.com/tile/1/2/3',
      cache: 'reload',
    });
    expect(transformMapRequest('https://other.example.com/tile/1/2/3')).toEqual({
      url: 'https://other.example.com/tile/1/2/3',
    });
  });

  it('does not retry same-origin requests, aborted requests or explicit cache modes', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchAvoidingStaleCors('/apps/demo/app.json')).rejects.toThrow(TypeError);
    const aborted = new AbortController();
    aborted.abort();
    await expect(fetchAvoidingStaleCors(SERVICE, { signal: aborted.signal })).rejects.toThrow(TypeError);
    await expect(fetchAvoidingStaleCors(SERVICE, { cache: 'no-store' })).rejects.toThrow(TypeError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('reports the original failure when the retry fails too', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')));
    await expect(fetchAvoidingStaleCors(SERVICE)).rejects.toThrow('offline');
    expect(transformMapRequest(SERVICE)).toEqual({ url: SERVICE });
  });
});
