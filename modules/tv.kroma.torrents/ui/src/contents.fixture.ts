import type { TorrentAnalysis, TorrentFileView } from '@kromatv/module-acquisition/schemas';

const GIB = 1024 ** 3;

/** A video file of 1 GiB that is no episode, with `overrides` on top. */
export function aFile(overrides: Partial<TorrentFileView> = {}): TorrentFileView {
  return {
    index: 0,
    path: 'Release/film.mkv',
    sizeBytes: GIB,
    isVideo: true,
    season: null,
    episode: null,
    ...overrides,
  };
}

/** The file of one episode, whose index is its number. */
export function anEpisode(season: number, episode: number): TorrentFileView {
  return aFile({
    index: season * 100 + episode,
    path: `Show/S${season}/e${episode}.mkv`,
    season,
    episode,
  });
}

/** Two seasons of two episodes, a film and a text file. */
export const MIXED_TORRENT: TorrentAnalysis = {
  kind: 'series',
  seasons: [1, 2],
  files: [
    anEpisode(1, 1),
    anEpisode(1, 2),
    anEpisode(2, 1),
    anEpisode(2, 2),
    aFile({ index: 1, path: 'Show/film.mkv' }),
    aFile({ index: 2, path: 'Show/readme.nfo', isVideo: false, sizeBytes: 1024 }),
  ],
};
