import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * The app library: every app the builder saved, on disk under `<dataDir>/apps/<id>/`:
 *
 *   meta.json       id, title and dates
 *   draft.json      the app being edited (saved by the builder as you go)
 *   published.json  the version served at /apps/<id>/, once published
 *
 * Writes go to a temporary file first and are renamed into place, so a crash
 * never leaves half a file behind.
 */
export interface AppMeta {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  /** When the current published version was published; absent while unpublished. */
  publishedAt?: string;
}

/** Ids are used in public URLs (`/apps/<id>/`): lowercase letters, digits and dashes. */
export const APP_ID = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;

export class AppNotFoundError extends Error {
  override name = 'AppNotFoundError';
}

export function slugify(text: string): string {
  return (
    text
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48)
      .replace(/-+$/, '') || 'app'
  );
}

/** The title shown in lists: the app's own title, if it has one. */
export function titleOf(document: unknown): string {
  const title = (document as { app?: { title?: unknown } } | null)?.app?.title;
  return typeof title === 'string' && title.trim() ? title.trim() : 'Untitled app';
}

async function writeJsonAtomic(path: string, value: unknown): Promise<void> {
  const temporary = `${path}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await rename(temporary, path);
}

async function readJson<T>(path: string): Promise<T | undefined> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
}

export class AppStore {
  private readonly root: string;
  private readonly now: () => Date;

  constructor(dataDir: string, now: () => Date = () => new Date()) {
    this.root = join(dataDir, 'apps');
    this.now = now;
  }

  private folder(id: string): string {
    if (!APP_ID.test(id)) throw new AppNotFoundError(`No app "${id}".`);
    return join(this.root, id);
  }

  async list(): Promise<AppMeta[]> {
    await mkdir(this.root, { recursive: true });
    const entries = await readdir(this.root, { withFileTypes: true });
    const metas = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && APP_ID.test(entry.name))
        .map((entry) => readJson<AppMeta>(join(this.root, entry.name, 'meta.json'))),
    );
    return metas
      .filter((meta): meta is AppMeta => meta !== undefined)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async meta(id: string): Promise<AppMeta> {
    const meta = await readJson<AppMeta>(join(this.folder(id), 'meta.json'));
    if (!meta) throw new AppNotFoundError(`No app "${id}".`);
    return meta;
  }

  /** Creates an app; its id comes from its title and is made unique. */
  async create(document: unknown): Promise<AppMeta> {
    await mkdir(this.root, { recursive: true });
    const title = titleOf(document);
    const base = slugify(title);
    for (let attempt = 1; attempt < 1000; attempt++) {
      const id = attempt === 1 ? base : `${base.slice(0, 44)}-${attempt}`;
      try {
        await mkdir(join(this.root, id));
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue;
        throw error;
      }
      const stamp = this.now().toISOString();
      const meta: AppMeta = { id, title, createdAt: stamp, updatedAt: stamp };
      await writeJsonAtomic(join(this.root, id, 'draft.json'), document);
      await writeJsonAtomic(join(this.root, id, 'meta.json'), meta);
      return meta;
    }
    throw new Error('Could not find a free id for the app.');
  }

  async draft(id: string): Promise<unknown> {
    const document = await readJson<unknown>(join(this.folder(id), 'draft.json'));
    if (document === undefined) throw new AppNotFoundError(`No app "${id}".`);
    return document;
  }

  async save(id: string, document: unknown): Promise<AppMeta> {
    const meta = await this.meta(id);
    const next: AppMeta = { ...meta, title: titleOf(document), updatedAt: this.now().toISOString() };
    await writeJsonAtomic(join(this.folder(id), 'draft.json'), document);
    await writeJsonAtomic(join(this.folder(id), 'meta.json'), next);
    return next;
  }

  /** The published version, or `undefined` when the app is not published. */
  async published(id: string): Promise<unknown> {
    if (!APP_ID.test(id)) return undefined;
    return readJson<unknown>(join(this.root, id, 'published.json'));
  }

  /** Publishes `document` (already validated) as the app's public version. */
  async publish(id: string, document: unknown): Promise<AppMeta> {
    const meta = await this.meta(id);
    const next: AppMeta = { ...meta, publishedAt: this.now().toISOString() };
    await writeJsonAtomic(join(this.folder(id), 'published.json'), document);
    await writeJsonAtomic(join(this.folder(id), 'meta.json'), next);
    return next;
  }

  async unpublish(id: string): Promise<AppMeta> {
    const { publishedAt: _removed, ...meta } = await this.meta(id);
    await rm(join(this.folder(id), 'published.json'), { force: true });
    await writeJsonAtomic(join(this.folder(id), 'meta.json'), meta);
    return meta;
  }

  async remove(id: string): Promise<void> {
    await this.meta(id);
    await rm(this.folder(id), { recursive: true, force: true });
  }
}
