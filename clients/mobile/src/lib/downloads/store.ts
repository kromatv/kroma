import type { MediaItem, StoryboardManifest } from '@kromatv/client/media';
import * as FileSystem from 'expo-file-system/legacy';
import { z } from 'zod';
import { draftName, readWhole, writeWhole } from '#mobile/lib/offline/whole-file';
import { forgetVideo } from '../../../modules/film-file';
import { earlierPaths, putInPlace, withListedPaths } from './film-shelf';
import { currentPath, DIR, nameOf } from './paths';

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
  /** The track is the pictures of a disc: the seconds of the film `path` holds. */
  pictures?: number;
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
  movedFrom?: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  sizeBytes: number;
  downloadedAt: string;
  posterPath?: string;
  subs?: OfflineSub[];
  storyboard?: { manifest: StoryboardManifest; spritePath: string };
}

export type DownloadState =
  | { status: 'none' }
  | { status: 'preparing'; progress: number }
  | { status: 'downloading'; progress: number }
  | { status: 'paused'; progress: number }
  | { status: 'queued' }
  | { status: 'waiting'; progress: number | null }
  | { status: 'done'; entry: DownloadEntry };

function relocated(entry: DownloadEntry): DownloadEntry {
  entry.fileUri = currentPath(entry.fileUri);
  if (entry.movedFrom) {
    entry.movedFrom = currentPath(entry.movedFrom);
  }
  if (entry.posterPath) {
    entry.posterPath = currentPath(entry.posterPath);
  }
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

async function storedList<T>(name: string): Promise<T[]> {
  return JSON.parse((await readWhole(DIR, name)) ?? '[]') as T[];
}

const none = () => [];

async function listed(entries: DownloadEntry[]): Promise<DownloadEntry[]> {
  const named = withListedPaths(entries);
  if (named.every((entry, at) => entry === entries[at])) {
    return entries;
  }
  // Written before a video moves: a launch cut short in between finds it by its name.
  return writeIndex(named).then(
    () => named,
    () => entries,
  );
}

/** The downloads on the phone, each at its path under this launch's folders.
 *  An entry whose media file is gone is left out, so its title plays online
 *  instead of failing on a file that is not there. Rejects when the list is there
 *  and cannot be read, which is not the same as holding none. */
export async function readIndex(): Promise<DownloadEntry[]> {
  const stored = (await storedList<DownloadEntry>(INDEX)).map(relocated);
  const named = await listed(stored);
  const entries = await Promise.all(named.map(putInPlace));
  const kept = await Promise.all(entries.map(present));
  const here = entries.filter((_, at) => kept[at]);
  if (named.some(({ movedFrom }) => movedFrom)) {
    await writeIndex(here).catch(none);
  }
  return here;
}

/** The titles among `entries` whose video is no longer on the phone: an iPhone
 *  lets the person delete it in Settings and in Files. */
export async function deletedOutside(entries: readonly DownloadEntry[]): Promise<string[]> {
  const kept = await Promise.all(entries.map(present));
  return entries.filter((_, at) => !kept[at]).map(({ itemId }) => itemId);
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

/** What a download holds on the phone: its video, its poster, its subtitles, its
 *  previews. */
export const filesOf = ({ fileUri, posterPath, subs, storyboard }: DownloadEntry): string[] => [
  fileUri,
  ...(posterPath ? [posterPath] : []),
  ...(subs ?? []).map(({ path }) => path),
  ...(storyboard ? [storyboard.spritePath] : []),
];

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
      for (const uri of [...earlierPaths(entry), ...filesOf(entry)]) {
        known.add(nameOf(uri));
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

export async function deleteEntryFiles(entry: DownloadEntry): Promise<void> {
  forgetVideo(entry.fileUri);
  await Promise.all(
    filesOf(entry).map((uri) =>
      FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined),
    ),
  );
}
