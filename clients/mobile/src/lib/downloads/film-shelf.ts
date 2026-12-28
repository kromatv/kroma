import type { MediaItem } from '@kromatv/client/media';
import { File } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import { listedFolder } from '#mobile/lib/phone-folders';
import { keepsFilmFiles } from '../../../modules/film-file';
import { filmName } from './film-name';
import { mediaPath, nameOf } from './paths';
import type { DownloadEntry } from './store';

const FILM_FILE = 'kmov';
const MP4_FAMILY = new Set(['mp4', 'm4v', 'mov']);

const extensionOf = (uri: string) => uri.slice(uri.lastIndexOf('.') + 1);

const listedAs = (ext: string) => (keepsFilmFiles && MP4_FAMILY.has(ext) ? FILM_FILE : ext);

/** Whether a download's video is a `.kmov`, which holds more than the film. */
export const isFilmFile = ({ fileUri }: Pick<DownloadEntry, 'fileUri'>): boolean =>
  extensionOf(fileUri) === FILM_FILE;

const isListed = ({ fileUri }: DownloadEntry) =>
  listedFolder !== null &&
  fileUri === `${listedFolder}${nameOf(fileUri)}` &&
  listedAs(extensionOf(fileUri)) === extensionOf(fileUri);

const spoken = (name: string) => name.toLowerCase();

function freeName(item: MediaItem, ext: string, taken: ReadonlySet<string>): string {
  const stem = filmName(item);
  let copy = 1;
  let name = `${stem}.${ext}`;
  while (taken.has(spoken(name))) {
    copy += 1;
    name = `${stem} ${copy}.${ext}`;
  }
  return name;
}

async function move(from: string, to: string): Promise<string> {
  await new File(from).move(new File(to)).catch(() => undefined);
  return new File(to).exists ? to : from;
}

/** Where a download's video can still be when it is not at the path its entry
 *  gives: the path it had before, or the one it was downloaded to. */
export function earlierPaths({ itemId, fileUri, movedFrom = fileUri }: DownloadEntry): string[] {
  return [movedFrom, mediaPath(itemId, extensionOf(movedFrom))];
}

/** Names the videos the phone does not list yet, or not as a `.kmov`. The names
 *  come from `entries` alone, so two reads of one index agree on them. */
export function withListedPaths(entries: DownloadEntry[]): DownloadEntry[] {
  if (!listedFolder) {
    return entries;
  }
  const taken = new Set(
    entries.filter(isListed).map(({ fileUri }) => spoken(decodeURIComponent(nameOf(fileUri)))),
  );
  return entries.map((entry) => {
    if (isListed(entry)) {
      return entry;
    }
    const name = freeName(entry.item, listedAs(extensionOf(entry.fileUri)), taken);
    taken.add(spoken(name));
    return {
      ...entry,
      movedFrom: entry.fileUri,
      fileUri: `${listedFolder}${encodeURIComponent(name)}`,
    };
  });
}

/** Puts an entry's video at the path the entry gives it, and answers the entry
 *  with the path the video really has. A file already there is the video itself,
 *  or one of the person's own while the video is still where it was. */
export async function putInPlace(entry: DownloadEntry): Promise<DownloadEntry> {
  if (!isListed(entry)) {
    return entry;
  }
  const { movedFrom: _, ...placed } = entry;
  const there = new File(entry.fileUri).exists;
  const from = earlierPaths(entry).find((uri) => new File(uri).exists);
  if (!from) {
    return placed;
  }
  return { ...placed, fileUri: there ? from : await move(from, entry.fileUri) };
}

/** Moves a video just downloaded where the phone lists it, under its title, and
 *  answers its path. It stays where it is on a phone that lists none. */
export async function shelve(item: MediaItem, fileUri: string): Promise<string> {
  if (!listedFolder) {
    return fileUri;
  }
  const names = await FileSystem.readDirectoryAsync(listedFolder).catch((): string[] => []);
  const name = freeName(item, listedAs(extensionOf(fileUri)), new Set(names.map(spoken)));
  return move(fileUri, `${listedFolder}${encodeURIComponent(name)}`);
}
