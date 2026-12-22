import type { TorrentAnalysis, TorrentFileView } from '@kromatv/module-acquisition/schemas';
import { describe, expect, it } from 'vitest';
import { detect, onlyFilesOf } from './manual-grab-content';

function video(index: number, season: number | null, episode: number | null): TorrentFileView {
  return {
    index,
    path: `file-${index}.mkv`,
    sizeBytes: 1024,
    isVideo: true,
    season,
    episode,
  };
}

function analysis(kind: string, files: TorrentFileView[], seasons: number[]): TorrentAnalysis {
  return { kind, seasons, files };
}

describe('what the files say the grab is for', () => {
  it('reads a single episode down to its season and number', () => {
    const found = detect(analysis('episode', [video(0, 3, 7)], [3]));

    expect(found).toEqual({ kind: 'episode', season: '3', episode: '7' });
  });

  it('takes the numbers of the episode, not of what sits beside it', () => {
    const trailer = video(0, null, null);
    const subtitles = { ...video(1, 9, 9), isVideo: false };
    const found = detect(analysis('episode', [trailer, subtitles, video(2, 3, 7)], [3]));

    expect(found).toEqual({ kind: 'episode', season: '3', episode: '7' });
  });

  it('reads an episode no file numbers without its numbers', () => {
    const found = detect(analysis('episode', [video(0, null, null)], []));

    expect(found).toEqual({ kind: 'episode', season: '', episode: '' });
  });

  it('reads a season pack as its season, with no episode to name', () => {
    const found = detect(analysis('season', [video(0, 2, 1), video(1, 2, 2), video(2, 2, 3)], [2]));

    expect(found).toEqual({ kind: 'season', season: '2', episode: '' });
  });

  it('leaves a multi-season pack without one season, because it has several', () => {
    const found = detect(analysis('series', [video(0, 1, 1), video(1, 2, 1)], [1, 2]));

    expect(found).toEqual({ kind: 'season', season: '', episode: '' });
  });

  it('reads a film as a film', () => {
    const found = detect(analysis('movie', [video(0, null, null)], []));

    expect(found).toEqual({ kind: 'movie', season: '', episode: '' });
  });

  it('says nothing when nothing in the torrent was recognised', () => {
    expect(detect(analysis('unknown', [], []))).toBeNull();
  });
});

describe('which files are downloaded alone', () => {
  const PACK = analysis('season', [video(3, 1, 3), video(1, 1, 1), video(2, 1, 2)], [1]);
  const NOTES = { ...video(9, null, null), isVideo: false };

  it('names the picked ones in the order of the torrent', () => {
    expect(onlyFilesOf(PACK, new Set([10, 9]))).toEqual([9, 10]);
  });

  it('names none when every video is picked, whatever else the torrent holds', () => {
    expect(onlyFilesOf({ ...PACK, files: [...PACK.files, NOTES] }, new Set([1, 2, 3]))).toBeNull();
  });

  it('names none when nothing is picked, or before the files are read', () => {
    expect(onlyFilesOf(PACK, new Set())).toBeNull();
    expect(onlyFilesOf(null, new Set([1]))).toBeNull();
  });
});
