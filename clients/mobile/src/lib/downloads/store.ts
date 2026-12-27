import type { MediaItem, StoryboardManifest } from '@kromatv/client/media';
import * as FileSystem from 'expo-file-system/legacy';
import { z } from 'zod';
import { draftName, makeFolder, readWhole, writeWhole } from '#mobile/lib/offline/whole-file';

export const DIR = `${FileSystem.documentDirectory}kroma-downloads/`;
const INDEX = 'index.json';
const WANTED = 'wanted.json';
const PAUSED = 'paused.json';
const LISTS = [INDEX, WANTED, PAUSED];

export interface OfflineSub {
  index: number;
  language: string | null;
  label?: string;
  title?: string | null;
  forced?: boolean;
  ai?: boolean;
  path: string;
}

/** The server and account a download was made for. */
export interface DownloadOwner {
  serverUrl: string;
  userId: string;
}

export interface DownloadEntry {
  itemId: string;
  owners?: DownloadOwner[];
  item: MediaItem;
  fileUri: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  sizeBytes: number;
  downloadedAt: string;
  subs?: OfflineSub[];
  storyboard?: { manifest: StoryboardManifest; spritePath: string };
}

export type DownloadState =
  | { status: 'none' }
  | { status: 'downloading'; progress: number }
  | { status: 'paused'; progress: number }
  | { status: 'queued' }
  | { status: 'waiting'; progress: number | null }
  | { status: 'done'; entry: DownloadEntry };

export function mediaPath(itemId: string, ext: string): string {
  return `${DIR}${itemId}.${ext}`;
}

const nameOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

/** The file `uri` names, under this launch's download directory. iOS moves the
 *  app's container to a new folder on every update, so a path an earlier build
 *  stored points at a folder that is gone. */
export function currentPath(uri: string): string {
  return `${DIR}${nameOf(uri)}`;
}

function relocated(entry: DownloadEntry): DownloadEntry {
  entry.fileUri = currentPath(entry.fileUri);
  for (const sub of entry.subs ?? []) {
    sub.path = currentPath(sub.path);
  }
  if (entry.storyboard) {
    entry.storyboard.spritePath = currentPath(entry.storyboard.spritePath);
  }
  return entry;
}

async function present(entry: DownloadEntry): Promise<boolean> {
  const info = await FileSystem.getInfoAsync(entry.fileUri).catch(() => null);
  return info?.exists !== false;
}

export function ensureDir(): Promise<void> {
  return makeFolder(DIR);
}

async function storedList<T>(name: string): Promise<T[]> {
  return JSON.parse((await readWhole(DIR, name)) ?? '[]') as T[];
}

const none = () => [];

/** The downloads on the phone, each at its path under this launch's directory.
 *  An entry whose media file is gone is left out, so its title plays online
 *  instead of failing on a file that is not there. Rejects when the list is there
 *  and cannot be read, which is not the same as holding none. */
export async function readIndex(): Promise<DownloadEntry[]> {
  const entries = (await storedList<DownloadEntry>(INDEX)).map(relocated);
  const kept = await Promise.all(entries.map(present));
  return entries.filter((_, at) => kept[at]);
}

function storeList(name: string, list: unknown[]): Promise<void> {
  return writeWhole(DIR, name, JSON.stringify(list));
}

export function writeIndex(entries: DownloadEntry[]): Promise<void> {
  return storeList(INDEX, entries);
}

/** Titles the user asked for that are not yet in the index; persisted because
 * iOS cancels background tasks on force-quit and they must be requeued at the
 * next launch. */
export function readWanted(): Promise<MediaItem[]> {
  return storedList<MediaItem>(WANTED).catch(none);
}

export function writeWanted(items: MediaItem[]): Promise<void> {
  return storeList(WANTED, items);
}

const PausedIds = z.array(z.string());

/** Titles the viewer paused. A launch keeps them parked, and lets any other
 * transfer the platform hands back paused carry on. */
export async function readPaused(): Promise<string[]> {
  const parsed = PausedIds.safeParse(await storedList<unknown>(PAUSED).catch(none));
  return parsed.success ? parsed.data : [];
}

export function writePaused(ids: string[]): Promise<void> {
  return storeList(PAUSED, ids);
}

/** Deletes everything in the download directory that no index entry claims.
 * Must run after still-running platform transfers are re-adopted, so their
 * in-flight files can be passed in as `live` rather than swept. */
export async function sweepOrphans(
  entries: DownloadEntry[],
  live: Iterable<string> = [],
): Promise<void> {
  try {
    const known = new Set<string>([...LISTS, ...LISTS.map(draftName)]);
    for (const entry of entries) {
      known.add(nameOf(entry.fileUri));
      for (const sub of entry.subs ?? []) {
        known.add(nameOf(sub.path));
      }
      if (entry.storyboard) {
        known.add(nameOf(entry.storyboard.spritePath));
      }
    }
    for (const uri of live) {
      known.add(nameOf(uri));
      // Android's downloader writes to a sibling temp file until the end.
      known.add(`${nameOf(uri)}.tmp`);
    }
    const names = await FileSystem.readDirectoryAsync(DIR);
    await Promise.all(
      names
        .filter((name) => !known.has(name))
        .map((name) =>
          FileSystem.deleteAsync(`${DIR}${name}`, { idempotent: true }).catch(() => undefined),
        ),
    );
  } catch {
    // No directory yet, or an unreadable one: nothing to reclaim.
  }
}

/** What a download holds on the phone: its video, its subtitles, its previews. */
export const filesOf = ({ fileUri, subs, storyboard }: DownloadEntry): string[] => [
  fileUri,
  ...(subs ?? []).map(({ path }) => path),
  ...(storyboard ? [storyboard.spritePath] : []),
];

export async function deleteEntryFiles(entry: DownloadEntry): Promise<void> {
  await Promise.all(
    filesOf(entry).map((uri) =>
      FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined),
    ),
  );
}
