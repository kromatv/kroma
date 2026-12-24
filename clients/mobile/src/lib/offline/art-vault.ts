import { hashString } from '@kromatv/core';
import { z } from 'zod';
import type { JsonFile } from './json-file';
import type { LogFile } from './log-file';

const MAX_BYTES = 300 * 1024 * 1024;
const SAVE_AFTER_MS = 3000;
const DRAIN_AFTER_MS = 2000;
const INDEX_FILE = 'index.log';
const DRAWN_AGAIN_MS = 24 * 60 * 60 * 1000;

const ArtEntry = z.object({
  url: z.string(),
  file: z.string(),
  bytes: z.number(),
  at: z.number(),
});
type ArtEntry = z.infer<typeof ArtEntry>;

/** The index an earlier version wrote whole at each change. */
export const KeptArt = z.object({ entries: z.array(ArtEntry) });
export type KeptArt = z.infer<typeof KeptArt>;

/** What the vault needs of the phone: its folder, its index with a line for
 *  each picture, the index an earlier version left, the image cache's file for
 *  an address, and the file operations. `copy` answers the bytes it wrote. */
export interface ArtDisk {
  folder: string;
  index: LogFile;
  oldIndex: JsonFile<KeptArt>;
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

const writeEntries = (entries: Iterable<ArtEntry>) =>
  [...entries].map((entry) => `\n${JSON.stringify(entry)}`).join('');

function readEntry(line: string): ArtEntry[] {
  try {
    return [ArtEntry.parse(JSON.parse(line))];
  } catch {
    return [];
  }
}

const oldestFirst = (a: ArtEntry, b: ArtEntry) => a.at - b.at;

function oldestWeighing(entries: Iterable<ArtEntry>, bytes: number): ArtEntry[] {
  const oldest: ArtEntry[] = [];
  let weight = 0;
  for (const entry of [...entries].sort(oldestFirst)) {
    if (weight >= bytes) {
      break;
    }
    weight += entry.bytes;
    oldest.push(entry);
  }
  return oldest;
}

/** The pictures the phone keeps for its server going out of reach: a copy of
 *  each one drawn, taken from the image cache, which can drop a picture on its
 *  own schedule. The least recently drawn go first past 300 MB. */
export class ArtVault {
  private readonly entries = new Map<string, ArtEntry>();
  private readonly pending = new Set<string>();
  private readonly unsaved = new Set<ArtEntry>();
  private readonly listeners = new Set<() => void>();
  private opening: Promise<void> | null = null;
  private draining: Promise<void> = Promise.resolve();
  private drainTimer: ReturnType<typeof setTimeout> | undefined;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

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
   *  later if the vault has none. One drawn again the same day is not noted
   *  twice. */
  keep(url: string): void {
    const entry = this.entries.get(url);
    if (entry) {
      this.drawnAgain(entry);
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
    this.unsaved.clear();
    await this.removeAll(gone);
    await this.disk.index.replace('').catch(ignore);
    this.changed();
  }

  private async load(): Promise<void> {
    const text = (await this.disk.index.read()) ?? (await this.fromOldIndex());
    const files = await this.disk.list();
    const there = new Set(files);
    const lines = text.split('\n').flatMap(readEntry);
    for (const entry of lines.filter(({ file }) => there.has(file))) {
      this.entries.set(entry.url, entry);
    }
    if (lines.length > 2 * this.entries.size) {
      await this.disk.index.replace(writeEntries(this.entries.values()));
    }
    const named = new Set([...this.entries.values()].map((entry) => entry.file));
    const strays = files.filter((name) => !named.has(name) && name !== INDEX_FILE);
    await Promise.all(strays.map((name) => this.disk.remove(`${this.disk.folder}${name}`)));
    this.changed();
  }

  private async fromOldIndex(): Promise<string> {
    const old = await this.disk.oldIndex.read();
    const text = old ? writeEntries(old.entries) : '';
    await this.disk.index.replace(text);
    return text;
  }

  private drawnAgain(entry: ArtEntry): void {
    const now = Date.now();
    if (now - entry.at > DRAWN_AGAIN_MS) {
      entry.at = now;
      this.saveSoon(entry);
    }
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
    const entry = { url, file, bytes, at: Date.now() };
    this.entries.set(url, entry);
    this.saveSoon(entry);
  }

  private async evict(): Promise<void> {
    const gone = oldestWeighing(this.entries.values(), this.bytes() - MAX_BYTES);
    for (const entry of gone) {
      this.entries.delete(entry.url);
    }
    await this.removeAll(gone);
  }

  private async removeAll(entries: readonly ArtEntry[]): Promise<void> {
    await Promise.all(entries.map(({ file }) => this.disk.remove(`${this.disk.folder}${file}`)));
  }

  private saveSoon(entry: ArtEntry): void {
    this.unsaved.add(entry);
    this.saveTimer ??= setTimeout(() => {
      this.saveTimer = undefined;
      const text = writeEntries(this.unsaved);
      this.unsaved.clear();
      void this.disk.index.append(text).catch(ignore);
    }, SAVE_AFTER_MS);
  }

  private changed(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
