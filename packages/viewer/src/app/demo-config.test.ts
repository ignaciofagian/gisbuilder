import { parseAppConfig } from '@ignaciofagian/gisbuilder-config';
import { describe, expect, it } from 'vitest';
import demoConfig from '../../public/app.json';

describe('demo config', () => {
  it('is a valid app config with a layout theme', () => {
    const result = parseAppConfig(demoConfig);
    expect(result.success ? [] : result.issues).toEqual([]);
    if (!result.success) return;
    expect(result.data.layout.theme).toBeDefined();
  });
});
