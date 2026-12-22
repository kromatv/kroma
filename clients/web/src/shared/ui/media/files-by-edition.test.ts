import { EditionId } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { ENGLISH, FRENCH, HEVC, mediaFile } from './file.fixture';
import { filesByEdition, filesOf } from './files-by-edition';

describe('filesOf', () => {
  it('lists the files the server sent', () => {
    const files = [mediaFile({ id: 'f1' }), mediaFile({ id: 'f2' })];

    expect(filesOf(mediaItem({ files }))).toEqual(files);
    expect(filesOf(mediaItem({ files: files.slice(1) }))).toEqual(files.slice(1));
  });

  it('describes one file from the title when the server sent none', () => {
    const subtitles = [{ language: 'fre', codec: 'subrip' }];
    const item = mediaItem({
      id: 'it1',
      relPath: 'Dune.mkv',
      durationMs: 9_300_000,
      video: HEVC,
      audio: FRENCH,
      audioTracks: [FRENCH, ENGLISH],
      subtitles,
    });

    expect(filesOf(item)).toEqual([
      {
        id: 'it1',
        relPath: 'Dune.mkv',
        container: 'mkv',
        durationMs: 9_300_000,
        video: HEVC,
        audio: FRENCH,
        audioTracks: [FRENCH, ENGLISH],
        subtitles,
        size: null,
        probed: true,
      },
    ]);
  });

  it('counts a title without a picture as a file nothing has read', () => {
    expect(filesOf(mediaItem())).toMatchObject([{ video: null, probed: false }]);
  });
});

describe('filesByEdition', () => {
  const extended = { id: EditionId.parse('extended'), name: 'Extended' };
  const theatrical = { id: EditionId.parse('theatrical'), name: null };

  it('groups the files by cut and keeps their number in the whole list', () => {
    const first = mediaFile({ id: 'f1', editionId: 'theatrical' });
    const second = mediaFile({ id: 'f2', editionId: 'extended' });

    expect(filesByEdition([extended, theatrical], [first, second])).toEqual([
      { edition: extended, files: [{ file: second, index: 1 }] },
      { edition: theatrical, files: [{ file: first, index: 0 }] },
    ]);
  });

  it('leaves out a cut no file holds', () => {
    const file = mediaFile({ editionId: 'extended' });

    expect(filesByEdition([extended, theatrical], [file])).toEqual([
      { edition: extended, files: [{ file, index: 0 }] },
    ]);
  });
});
