// One normalized "title" model that both the library fiche (owned) and the
// discover fiche (TMDB / request flow) render through.

import type { KromaClient } from '@kromatv/client';
import { hasPermission, type User } from '@kromatv/client/accounts';
import type { DiscoverDetail, DiscoverEntry } from '@kromatv/client/discovery';
import type {
  AgeRating,
  CastMember,
  CrewMember,
  MediaCard,
  MediaItem,
  Metadata,
  Show,
  ShowDetail,
  UpNext,
  VideoTrack,
} from '@kromatv/client/media';
import type { RequestStatus } from '@kromatv/client/requests';
import {
  ageRatingOf,
  directorsOf,
  formatRuntime,
  genreLabels,
  titleLengthMs,
  tmdbIdOf,
} from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { imageUrl } from '#web/shared/lib/connection/api';
import {
  discoverSeasons,
  mergeSeasons,
  type TitleSeason,
} from '#web/shared/lib/catalog/title-seasons';

export interface SimilarTarget {
  key: string;
  title: string;
  poster: string;
  genre: string;
  localId: string | null;
  tmdbId: number | null;
  kind: 'movie' | 'show';
}

export interface TitleView {
  kind: 'movie' | 'show';
  tmdbId: number | null;
  localId: string | null;
  inLibrary: boolean;
  title: string;
  originalTitle: string | null;
  year: number | null;
  rating: number | null;
  ageRating: AgeRating | null;
  overview: string | null;
  tagline: string | null;
  genres: string[];
  runtimeMin: number | null;
  poster: string;
  backdrop: string | null;
  directors: CrewMember[];
  cast: CastMember[];
  studios: string[];
  countries: readonly string[];
  tags: readonly string[];
  originalLanguage: string | null;
  themeUrl: string | null;
  video: VideoTrack | null;
  playable: MediaItem | null;
  playLabel: string | null;
  seasons: TitleSeason[];
  requestStatus: RequestStatus | null;
  requestProgress: number | null;
  canRequest: boolean;
  similar: SimilarTarget[];
}

/** `discover` overlays availability + request state onto owned content; it is
 * null when unavailable or the viewer lacks permission. */
export type TitleInput =
  | { source: 'movie'; item: MediaItem; similar: MediaCard[]; discover: DiscoverDetail | null }
  | {
      source: 'show';
      detail: ShowDetail;
      similarShows: Show[];
      upNext: UpNext | null;
      discover: DiscoverDetail | null;
    }
  | { source: 'discover'; detail: DiscoverDetail };

/** Who a title page is built for: the client it reads art from, their language and account. */
export interface TitleViewer {
  client: KromaClient;
  t: Translate;
  user: User | null;
}

type Meta = Metadata | null | undefined;

const NOTHING_OWNED = {
  countries: [],
  tags: [],
  originalLanguage: null,
  themeUrl: null,
  video: null,
  playable: null,
  playLabel: null,
};

const PLAY_EPISODE = 'player.playEpisode';
const RESUME_EPISODE = 'player.resumeEpisode';
type EpisodeKey = typeof PLAY_EPISODE | typeof RESUME_EPISODE;

const storyOf = (meta: Meta) => ({
  originalTitle: meta?.originalTitle ?? null,
  overview: meta?.overview ?? null,
  tagline: meta?.tagline ?? null,
});
const scoresOf = (meta: Meta) => ({
  tmdbId: tmdbIdOf(meta?.tmdbId),
  rating: meta?.rating ?? null,
  ageRating: ageRatingOf(meta),
});
const creditsOf = (meta: Meta) => ({
  directors: directorsOf(meta?.crew),
  cast: meta?.cast ?? [],
  studios: meta?.studios ?? [],
});
const originOf = (meta: Meta) => ({
  countries: meta?.countries ?? [],
  originalLanguage: meta?.originalLanguage ?? null,
  tags: meta?.tags ?? [],
});
const ownedFacts = (t: Translate, meta: Meta) => ({
  ...storyOf(meta),
  ...scoresOf(meta),
  ...creditsOf(meta),
  ...originOf(meta),
  genres: genreLabels(t, meta),
});
const requestOf = (discover: DiscoverDetail | null) => ({
  requestStatus: discover?.requestStatus ?? null,
  requestProgress: discover?.requestProgress ?? null,
});
const minutesOf = (metadata: Meta, durationMs: number | null | undefined) =>
  Math.round(titleLengthMs({ durationMs, metadata }) / 60_000) || null;

const mayRequest = (user: User | null, tmdbId: number | null) =>
  tmdbId != null && user != null && hasPermission(user, 'requests.create');

/** The "more like this" tiles for a movie, from its neighbours' cards. */
export function movieSimilarTargets(
  c: KromaClient,
  t: Translate,
  cards: readonly MediaCard[],
): SimilarTarget[] {
  return cards.map((m) => ({
    key: m.id,
    title: m.title,
    poster: c.media.artwork.posterFor(m),
    genre: genreLabels(t, m.metadata)[0] ?? t('content.film'),
    localId: m.id,
    tmdbId: null,
    kind: 'movie',
  }));
}

function showSimilarTargets({ client, t }: TitleViewer, shows: readonly Show[]): SimilarTarget[] {
  return shows.map((s) => ({
    key: s.id,
    title: s.title,
    poster: client.media.artwork.showPosterFor(s),
    genre: t('content.seasonCount', { count: s.seasonCount }),
    localId: s.id,
    tmdbId: null,
    kind: 'show',
  }));
}

function discoverSimilarTarget(t: Translate, e: DiscoverEntry): SimilarTarget {
  return {
    key: e.inLibrary && e.localId ? e.localId : `tmdb:${e.tmdbId}`,
    title: e.title,
    poster: imageUrl(e.posterUrl) ?? '',
    genre: t(e.kind === 'show' ? 'discover.kindShow' : 'discover.kindMovie'),
    localId: e.localId,
    tmdbId: e.tmdbId,
    kind: e.kind,
  };
}

function episodeLabel(t: Translate, episode: MediaItem | null, key: EpisodeKey): string | null {
  if (episode?.season == null || episode.episode == null) {
    return null;
  }
  return t(key, { season: episode.season, episode: episode.episode });
}

function showPlay(t: Translate, detail: ShowDetail, upNext: UpNext | null) {
  const playable = upNext?.item ?? detail.seasons[0]?.episodes[0] ?? null;
  const key = upNext?.resume ? RESUME_EPISODE : PLAY_EPISODE;
  return { playable, playLabel: episodeLabel(t, playable, key) };
}

type Source<S extends TitleInput['source']> = Extract<TitleInput, { source: S }>;

function movieView(viewer: TitleViewer, { item, similar, discover }: Source<'movie'>): TitleView {
  const { client, t } = viewer;
  return {
    kind: 'movie',
    localId: item.id,
    inLibrary: true,
    title: item.title,
    year: item.year ?? null,
    ...ownedFacts(t, item.metadata),
    runtimeMin: minutesOf(item.metadata, item.durationMs),
    poster: client.media.artwork.posterFor(item),
    backdrop: client.media.artwork.backdropFor(item),
    themeUrl: null,
    video: item.video,
    playable: item,
    playLabel: null,
    seasons: [],
    ...requestOf(discover),
    canRequest: false,
    similar: movieSimilarTargets(client, t, similar),
  };
}

function showView(viewer: TitleViewer, input: Source<'show'>): TitleView {
  const { client, t, user } = viewer;
  const { detail, discover } = input;
  const { show } = detail;
  const facts = ownedFacts(t, show.metadata);
  return {
    kind: 'show',
    localId: show.id,
    inLibrary: true,
    title: show.title,
    year: show.year ?? null,
    ...facts,
    runtimeMin: minutesOf(show.metadata, null),
    poster: client.media.artwork.showPosterFor(show),
    backdrop: client.media.artwork.backdropFor(show),
    themeUrl: client.media.artwork.themeFor(show),
    video: show.video,
    ...showPlay(t, detail, input.upNext),
    seasons: mergeSeasons(client, detail, discover),
    ...requestOf(discover),
    canRequest: discover != null && mayRequest(user, facts.tmdbId),
    similar: showSimilarTargets(viewer, input.similarShows),
  };
}

function discoverView({ t, user }: TitleViewer, d: DiscoverDetail): TitleView {
  return {
    kind: d.kind,
    tmdbId: d.tmdbId,
    localId: d.localId,
    inLibrary: d.inLibrary,
    title: d.title,
    originalTitle: d.originalTitle,
    year: d.year,
    rating: d.rating,
    ageRating: d.ageRating,
    overview: d.overview,
    tagline: d.tagline,
    genres: genreLabels(t, d),
    runtimeMin: d.runtimeMin,
    poster: imageUrl(d.posterUrl) ?? '',
    backdrop: imageUrl(d.backdropUrl),
    directors: directorsOf(d.crew),
    cast: d.cast,
    studios: d.studios,
    ...NOTHING_OWNED,
    seasons: discoverSeasons(d),
    requestStatus: d.requestStatus,
    requestProgress: d.requestProgress,
    canRequest: mayRequest(user, d.tmdbId),
    similar: d.similar.map((e) => discoverSimilarTarget(t, e)),
  };
}

/** The one view a title page renders, from an owned movie or show or a TMDB title. */
export function buildTitleView(viewer: TitleViewer, input: TitleInput): TitleView {
  if (input.source === 'movie') {
    return movieView(viewer, input);
  }
  if (input.source === 'show') {
    return showView(viewer, input);
  }
  return discoverView(viewer, input.detail);
}

/** "2h08" for a runtime in minutes, or an empty string when none is known. */
export function runtimeText(t: Translate, runtimeMin: number | null): string {
  return formatRuntime(t, (runtimeMin ?? 0) * 60_000);
}

/** "2024 · 2h08" from a not-owned title's year + TMDB runtime (movies only). */
export function tmdbMetaLine(t: Translate, year: number | null, runtimeMin: number | null): string {
  const parts: string[] = [];
  if (year) {
    parts.push(String(year));
  }
  const rt = runtimeText(t, runtimeMin);
  if (rt) {
    parts.push(rt);
  }
  return parts.join(' · ');
}
