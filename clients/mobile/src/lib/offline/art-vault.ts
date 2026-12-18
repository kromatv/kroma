import { hashString } from '@kromatv/core';
import { z } from 'zod';
import type { JsonFile } from './json-file';

const MAX_BYTES = 300 * 1024 * 1024;
const SAVE_AFTER_MS = 3000;
const DRAIN_AFTER_MS = 2000;
const INDEX_FILES = new Set(['index.json', 'index.draft.json']);

const ArtEntry = z.object({
  url: z.string(),
  file: z.string(),
  bytes: z.number(),
  at: z.number(),
});
type ArtEntry = z.infer<typeof ArtEntry>;

/** The vault's index: every picture it holds, by the address it was drawn from. */
export const KeptArt = z.object({ entries: z.array(ArtEntry) });
export type KeptArt = z.infer<typeof KeptArt>;

/** What the vault needs of the phone: its folder, its index file, the image
 *  cache's file for an address, and the file operations. `copy` answers the
 *  bytes it wrote. */
export interface ArtDisk {
  folder: string;
  index: JsonFile<KeptArt>;
  cachedFile(url: string): Promise<string | null>;
  copy(from: string, to: string): Promise<number>;
  remove(file: string): Promise<void>;
  list(): Promise<string[]>;
}

const slug = (text: string) => text.replaceAll(/[^a-zA-Z0-9]+/g, '_').slice(-80);

/** The file name the picture drawn from `url` is kept under. */
export function artFileName(url: string): string {
  return `${slug(url)}-${hashString(url).toString(36)}`;
}

const ignore = () => undefined;

const oldestFirst = (a: ArtEntry, b: ArtEntry) => a.at - b.at;

/** The pictures the phone keeps for its server going out of reach: a copy of
 *  each one drawn, taken from the image cache, which can drop a picture on its
 *  own schedule. The least recently drawn go first past 300 MB. */
export class ArtVault {
  private readonly entries = new Map<string, ArtEntry>();
  private readonly pending = new Set<string>();
  private readonly listeners = new Set<() => void>();
  private opening: Promise<void> | null = null;
  private draining: Promise<void> = Promise.resolve();
  private drainTimer: ReturnType<typeof setTimeout> | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;
  private version = 0;

  constructor(private readonly disk: ArtDisk) {}

  /** Reads the index once, and deletes the files it does not name. */
  open(): Promise<void> {
    this.opening ??= this.load().catch(ignore);
    return this.opening;
  }

  /** The kept copy of the picture drawn from `url`, as a file address. */
  fileOf(url: string): string | null {
    const entry = this.entries.get(url);
    return entry ? `${this.disk.folder}${entry.file}` : null;
  }

  /** Notes that the picture at `url` was just drawn: a copy is taken a moment
   *  later if the vault has none. */
  keep(url: string): void {
    const entry = this.entries.get(url);
    if (entry) {
      entry.at = Date.now();
      this.saveSoon();
      return;
    }
    this.pending.add(url);
    this.drainTimer ??= setTimeout(() => this.drain(), DRAIN_AFTER_MS);
  }

  /** Calls `listener` once the index is read, and once it is cleared. A copy
   *  taken later needs no call: it only matters once the server is out of
   *  reach, which redraws. */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    void this.open();
    return () => this.listeners.delete(listener);
  };

  /** Changes each time `subscribe`'s listeners are called. */
  snapshot = (): number => this.version;

  /** Resolves once the copies under way are taken. */
  settled(): Promise<void> {
    return this.draining;
  }

  /** The bytes the kept copies take on the phone. */
  bytes(): number {
    return [...this.entries.values()].reduce((sum, entry) => sum + entry.bytes, 0);
  }

  /** Deletes every kept copy, once the copies under way are taken. */
  async clear(): Promise<void> {
    await this.open();
    await this.settled();
    const gone = [...this.entries.values()];
    this.entries.clear();
    this.pending.clear();
    await Promise.all(gone.map((entry) => this.disk.remove(`${this.disk.folder}${entry.file}`)));
    await this.disk.index.write({ entries: [] }).catch(ignore);
    this.changed();
  }

  private async load(): Promise<void> {
    const kept = await this.disk.index.read();
    for (const entry of kept?.entries ?? []) {
      this.entries.set(entry.url, entry);
    }
    const named = new Set([...this.entries.values()].map((entry) => entry.file));
    const strays = (await this.disk.list()).filter(
      (name) => !named.has(name) && !INDEX_FILES.has(name),
    );
    await Promise.all(strays.map((name) => this.disk.remove(`${this.disk.folder}${name}`)));
    this.changed();
  }

  private drain(): void {
    this.drainTimer = undefined;
    const urls = [...this.pending];
    this.pending.clear();
    const opened = this.draining.then(() => this.open());
    this.draining = urls
      .reduce((done, url) => done.then(() => this.copyIn(url)).catch(ignore), opened)
      .then(() => this.evict())
      .catch(ignore);
  }

  private async copyIn(url: string): Promise<void> {
    const from = this.entries.has(url) ? null : await this.disk.cachedFile(url);
    if (!from) {
      return;
    }
    const file = artFileName(url);
    const bytes = await this.disk.copy(from, `${this.disk.folder}${file}`);
    this.entries.set(url, { url, file, bytes, at: Date.now() });
    this.saveSoon();
  }

  private async evict(): Promise<void> {
    let total = this.bytes();
    const gone: ArtEntry[] = [];
    for (const entry of [...this.entries.values()].sort(oldestFirst)) {
      if (total <= MAX_BYTES) {
        break;
      }
      total -= entry.bytes;
      gone.push(entry);
    }
    for (const entry of gone) {
      this.entries.delete(entry.url);
    }
    await Promise.all(gone.map((entry) => this.disk.remove(`${this.disk.folder}${entry.file}`)));
    if (gone.length > 0) {
      this.saveSoon();
    }
  }

  private saveSoon(): void {
    this.saveTimer ??= setTimeout(() => {
      this.saveTimer = undefined;
      void this.disk.index.write({ entries: [...this.entries.values()] }).catch(ignore);
    }, SAVE_AFTER_MS);
  }

  private changed(): void {
    this.version += 1;
    for (const listener of this.listeners) {
      listener();
    }
  }
}
