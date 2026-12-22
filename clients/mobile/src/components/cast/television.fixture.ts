import { CastNowPlaying, CastReceiver } from '@kromatv/client/cast';
import { MediaItem } from '@kromatv/client/media';
import { movieCard } from '#mobile/lib/home-entry.fixture';

interface Playing {
  state?: string;
  matched?: string;
  durationMs?: number;
}

/** The television in the living room, playing nothing unless told. */
export const television = (over: { nowPlaying?: CastNowPlaying } = {}): CastReceiver =>
  CastReceiver.parse({
    id: 'tv-salon-01',
    name: 'Salon',
    platform: 'Tizen',
    username: 'alice',
    network: 'LAN',
    ...over,
  });

/** The film "Dune", with the page of a matched one when `matched` names it. */
export const film = (over: { matched?: string; showTitle?: string } = {}): MediaItem =>
  MediaItem.parse({
    ...movieCard('dune', { title: 'Dune', matched: over.matched }),
    showId: null,
    showTitle: over.showTitle ?? null,
    season: null,
    episode: null,
    episodeEnd: null,
    episodeTitle: null,
    container: 'mkv',
    relPath: null,
    audio: null,
    audioTracks: [],
    subtitles: [],
    files: [],
  });

/** "Dune" on a television. */
export const filmPlaying = (over: Playing = {}): CastNowPlaying =>
  CastNowPlaying.parse({
    item: film(over),
    state: over.state ?? 'playing',
    positionMs: 0,
    durationMs: over.durationMs ?? 6_000_000,
    bufferedMs: 0,
    volume: 100,
    muted: false,
    audio: [],
    subtitles: [],
    qualities: [],
  });
