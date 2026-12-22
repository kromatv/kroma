import { type Edition, type MediaFile, MediaFileId, type MediaItem } from '@kromatv/client/media';

export interface NumberedFile {
  file: MediaFile;
  index: number;
}

interface EditionFiles {
  edition: Edition;
  files: NumberedFile[];
}

function fileOf(item: MediaItem): MediaFile {
  const { container, durationMs, relPath, video, audio, audioTracks, subtitles } = item;
  return {
    id: MediaFileId.parse(item.id),
    container,
    durationMs,
    relPath,
    video,
    audio,
    audioTracks,
    subtitles,
    size: null,
    probed: video !== null,
  };
}

/** The files behind `item`, or the one its own fields describe where the
 *  server lists none. */
export function filesOf(item: MediaItem): MediaFile[] {
  return item.files.length > 0 ? item.files : [fileOf(item)];
}

/** `files` under the cut each one holds, numbered by their place in the whole
 *  list. A cut no file holds is left out. */
export function filesByEdition(
  editions: readonly Edition[],
  files: readonly MediaFile[],
): EditionFiles[] {
  const numbered = files.map((file, index) => ({ file, index }));
  return editions
    .map((edition) => ({
      edition,
      files: numbered.filter(({ file }) => file.editionId === edition.id),
    }))
    .filter((group) => group.files.length > 0);
}
