import type { MediaItem } from '@kromatv/client/media';
import { File } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import { listedFolder } from '#mobile/lib/phone-folders';
import { filmName } from './film-name';
import { mediaPath, nameOf } from './paths';
import type { DownloadEntry } from './store';

type Video = Pick<DownloadEntry, 'itemId' | 'fileUri'>;

const extensionOf = (uri: string) => uri.slice(uri.lastIndexOf('.') + 1);

const isListed = ({ fileUri }: Video) =>
  listedFolder !== null && fileUri === `${listedFolder}${nameOf(fileUri)}`;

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

/** Where a download's video lies before it is put where the phone lists it. */
export function unlistedPath({ itemId, fileUri }: Video): string {
  return mediaPath(itemId, extensionOf(fileUri));
}

/** Names the videos the phone does not list yet. The names come from `entries`
 *  alone, so two reads of one index agree on them. */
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
    const name = freeName(entry.item, extensionOf(entry.fileUri), taken);
    taken.add(spoken(name));
    return { ...entry, fileUri: `${listedFolder}${encodeURIComponent(name)}` };
  });
}

/** Puts an entry's video at the path the entry gives it, unless it is there, and
 *  answers the entry with the path the video really has. */
export async function putInPlace(entry: DownloadEntry): Promise<DownloadEntry> {
  const { fileUri } = entry;
  if (!isListed(entry) || new File(fileUri).exists) {
    return entry;
  }
  return { ...entry, fileUri: await move(unlistedPath(entry), fileUri) };
}

/** Moves a video just downloaded where the phone lists it, under its title, and
 *  answers its path. It stays where it is on a phone that lists none. */
export async function shelve(item: MediaItem, fileUri: string): Promise<string> {
  if (!listedFolder) {
    return fileUri;
  }
  const names = await FileSystem.readDirectoryAsync(listedFolder).catch((): string[] => []);
  const name = freeName(item, extensionOf(fileUri), new Set(names.map(spoken)));
  return move(fileUri, `${listedFolder}${encodeURIComponent(name)}`);
}
