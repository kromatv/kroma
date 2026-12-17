import { type AudioTrack, MediaItem } from '@kromatv/client/media';

/** One audio track of a test title. */
export const dub = (index: number, language: string | null): AudioTrack => ({
  index,
  codec: 'aac',
  channels: 2,
  language,
  title: null,
  default: false,
  region: null,
});

/** The track a test title plays first. */
export const defaultDub = (index: number, language: string): AudioTrack =>
  Object.assign(dub(index, language), { default: true });

/** A probed movie with these audio tracks and nothing else on disk. */
export const movie = (audioTracks: AudioTrack[]): MediaItem =>
  MediaItem.parse({
    id: 'i1',
    title: 'Heat',
    kind: 'movie',
    year: null,
    library: 'lib',
    addedAt: '2026-01-01T00:00:00Z',
    metadata: null,
    showId: null,
    showTitle: null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    container: 'mkv',
    durationMs: null,
    relPath: null,
    video: null,
    audio: audioTracks[0] ?? null,
    audioTracks,
    subtitles: [],
    files: [],
    defaultFileId: null,
  });

/** The first episode of season 2 of the series `showId`, with nothing on disk. */
export const episodeOf = (showId: string): MediaItem =>
  MediaItem.parse({
    ...movie([]),
    id: 'e1',
    kind: 'episode',
    title: 'The Dundies',
    showId,
    showTitle: 'The Office',
    season: 2,
    episode: 1,
  });
