import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppStore } from './app-store.ts';

let dataDir: string;
let store: AppStore;

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'gisbuilder-store-'));
  store = new AppStore(dataDir);
});

afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

const accept = (): void => undefined;

describe('AppStore changes to one app at the same time', () => {
  it('never loses the publish state to an autosave running alongside', async () => {
    const { id } = await store.create({ app: { title: 'Race' } });
    for (let round = 0; round < 20; round++) {
      await Promise.all([store.save(id, { app: { title: 'Race' } }), store.publish(id, accept)]);
      expect((await store.meta(id)).publishedAt).toBeDefined();
      await Promise.all([store.save(id, { app: { title: 'Race' } }), store.unpublish(id)]);
      expect((await store.meta(id)).publishedAt).toBeUndefined();
      expect(await store.published(id)).toBeUndefined();
    }
  });

  it('publishes the draft as it is when the publish runs', async () => {
    const { id } = await store.create({ app: { title: 'First' } });
    await Promise.all([store.save(id, { app: { title: 'Second' } }), store.publish(id, accept)]);
    expect(await store.published(id)).toEqual({ app: { title: 'Second' } });
  });

  it('keeps going after a refused publish', async () => {
    const { id } = await store.create({ app: { title: 'Refused' } });
    await expect(
      store.publish(id, () => {
        throw new Error('Has problems');
      }),
    ).rejects.toThrow('Has problems');
    expect((await store.save(id, { app: { title: 'Fixed' } })).title).toBe('Fixed');
    expect(await store.published(id)).toBeUndefined();
  });
});
