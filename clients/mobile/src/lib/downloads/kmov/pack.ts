import { File, type FileHandle, FileMode } from 'expo-file-system';
import { cutFile } from '../../../../modules/film-file';
import type { DownloadEntry } from '../store';
import { type Label, partBox, readParts } from './boxes';

interface Part {
  label: Label;
  bytes: () => Promise<Uint8Array>;
}

const fileBytes = (uri: string) => () => new File(uri).bytes();

/** What goes after the film of `entry`: the title, its poster, its subtitles and
 *  the pictures of its scrub bar, those of them the phone has. */
function partsOf({ item, posterPath, subs = [], storyboard }: DownloadEntry): Part[] {
  const title = new TextEncoder().encode(JSON.stringify(item));
  return [
    { label: { part: 'title' }, bytes: () => Promise.resolve(title) },
    ...(posterPath ? [{ label: { part: 'poster' }, bytes: fileBytes(posterPath) }] : []),
    ...subs.map(({ path, ...track }) => ({
      label: { part: `subtitles ${track.index}`, track },
      bytes: fileBytes(path),
    })),
    ...(storyboard
      ? [
          {
            label: { part: 'storyboard', manifest: storyboard.manifest },
            bytes: fileBytes(storyboard.spritePath),
          },
        ]
      : []),
  ];
}

async function write(handle: FileHandle, { label, bytes }: Part): Promise<void> {
  const data = await bytes().catch(() => null);
  if (data) {
    await handle.writeBytes(partBox(label, data));
  }
}

async function complete(handle: FileHandle, entry: DownloadEntry): Promise<void> {
  const held = await readParts(handle, entry.sizeBytes);
  if (!held) {
    return;
  }
  const missing = partsOf(entry).filter(({ label }) => !held.names.includes(label.part));
  if (missing.length === 0) {
    return;
  }
  await cutFile(entry.fileUri, held.end);
  handle.offset = held.end;
  await missing.reduce(
    (written, part) => written.then(() => write(handle, part)),
    Promise.resolve(),
  );
}

/** Writes after the film of `entry` what its file does not hold yet. The film's
 *  own bytes are never written, and what an app stopped halfway left is written
 *  again, so nothing is lost whenever it stops. */
export async function pack(entry: DownloadEntry): Promise<void> {
  const handle = new File(entry.fileUri).open(FileMode.ReadWrite);
  try {
    await complete(handle, entry);
  } finally {
    handle.close();
  }
}
