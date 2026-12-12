import { describe, expect, it } from 'vitest';
import { urlWithView, viewFromUrl } from './url-view';

describe('url view', () => {
  it('reads WAB-style center and level, and extents', () => {
    expect(viewFromUrl('?center=-56.2,-34.9&level=12')).toMatchObject({ center: [-56.2, -34.9], zoom: 12 });
    expect(viewFromUrl('?center=-56.2,-34.9')).toMatchObject({ zoom: 12 });
    expect(viewFromUrl('?extent=-58,-35,-53,-30')).toMatchObject({ bounds: [-58, -35, -53, -30] });
    expect(viewFromUrl('?center=a,b')).toBeNull();
    expect(viewFromUrl('?extent=1,2,0,3')).toBeNull();
  });

  it('writes a shareable link that keeps other parameters', () => {
    const link = urlWithView('https://x.test/?config=./app.json&zoom=3', {
      center: [-56.123456, -34.9],
      zoom: 11.5,
    });
    expect(link).toBe('https://x.test/?config=.%2Fapp.json&center=-56.12346%2C-34.90000&zoom=11.50');
  });
});
