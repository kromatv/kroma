// Card-builders for the rows KROMA publishes OUT to a television's home screen:
// the Android TV preview channels and the Watch Next row. The providers own the
// effects; this owns the shape, so it is testable without React.

import type { KromaClient } from '@kromatv/client';
import type { CardSection, ContinueItem, MediaCard, MediaItem } from '@kromatv/client/media';
import { watchNextEntries } from '@kromatv/core';

// A launcher card is drawn 1280 wide; asking for the original ships a
// multi-megabyte still to a shelf that shows a thumbnail.
const LAUNCHER_ART_W = 1280;
const MAX_PROGRAMS = 20;

// Only the evergreen rows are mirrored: the personalized/themed rows `/api/home`
// also returns make unstable launcher channels. Their server ids are fixed (see
// services/sections build_home).
const GENERIC_HOME_ROWS = ['recent', 'for-you', 'trending'] as const;

export type HomeProgram = {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  backdropUrl?: string;
  kind: string;
};

// The launcher backend keys each channel by its ROW INDEX (see HomeChannel.kt),
// so the section id is not sent - only the display title + its programs.
export type HomeChannelSpec = { title: string; items: HomeProgram[] };

export type WatchNextItem = {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  backdropUrl?: string;
  showId?: string;
  season?: number;
  episode?: number;
  progressMs: number;
  durationMs: number;
  kind: string;
  updatedAtMs: number;
};

function yearOf({ year }: Pick<MediaCard, 'year'>): string {
  return year ? String(year) : '';
}

function backdropOf(title: MediaCard | MediaItem, client: KromaClient): string | undefined {
  return client.media.artwork.backdropFor(title, LAUNCHER_ART_W) ?? undefined;
}

function toProgram(movie: MediaCard, client: KromaClient): HomeProgram {
  const art = `${client.baseUrl}/api/items/${encodeURIComponent(movie.id)}/card?v=${encodeURIComponent(movie.addedAt)}`;
  return {
    id: movie.id,
    title: movie.title,
    subtitle: yearOf(movie),
    imageUrl: art,
    backdropUrl: backdropOf(movie, client),
    kind: 'movie',
  };
}

// Movies only: the launcher preview deep link resolves a movie id.
function programsOf(section: CardSection, client: KromaClient): HomeProgram[] {
  const seen = new Set<string>();
  const items: HomeProgram[] = [];
  for (const e of section.items) {
    if (e.type !== 'movie' || seen.has(e.item.id)) {
      continue;
    }
    seen.add(e.item.id);
    items.push(toProgram(e.item, client));
    if (items.length >= MAX_PROGRAMS) {
      break;
    }
  }
  return items;
}

export function buildHomeChannels(
  sections: readonly CardSection[],
  client: KromaClient,
): HomeChannelSpec[] {
  const byId = new Map(sections.map((s) => [s.id, s]));
  const channels: HomeChannelSpec[] = [];
  for (const id of GENERIC_HOME_ROWS) {
    const s = byId.get(id);
    if (!s) {
      continue;
    }
    const items = programsOf(s, client);
    if (items.length) {
      channels.push({ title: s.title, items });
    }
  }
  // A server that renamed those ids would silently publish nothing.
  if (!channels.length && sections.length) {
    console.warn('[KROMA] no generic home rows matched section ids', GENERIC_HOME_ROWS);
  }
  return channels;
}

function cardArt(c: ContinueItem, client: KromaClient): string {
  const progress = c.durationMs ? c.positionMs / c.durationMs : 0;
  const params = new URLSearchParams({ label: 'Reprendre', v: c.item.addedAt });
  if (progress > 0) {
    params.set('progress', progress.toFixed(3));
  }
  return `${client.baseUrl}/api/items/${encodeURIComponent(c.item.id)}/card?${params}`;
}

// Launchers link an episode card to the SHOW: the movie catalogue cannot
// resolve an episode id.
function episodeOf({ showId, season, episode }: MediaItem) {
  return {
    showId: showId ?? undefined,
    season: season ?? undefined,
    episode: episode ?? undefined,
  };
}

// `backdropUrl` is the clean art for Top Shelf, which draws its own title and
// progress bar and would otherwise show two.
function watchNextItem(entry: ContinueItem, client: KromaClient): WatchNextItem {
  const { item, positionMs, durationMs, updatedAt } = entry;
  return {
    id: item.id,
    title: item.showTitle ?? item.title,
    subtitle: item.episodeTitle ?? yearOf(item),
    imageUrl: cardArt(entry, client),
    backdropUrl: backdropOf(item, client),
    ...episodeOf(item),
    progressMs: Math.round(positionMs),
    durationMs: Math.round(durationMs ?? 0),
    kind: item.kind,
    updatedAtMs: Date.parse(updatedAt) || Date.now(),
  };
}

export function buildWatchNext(items: ContinueItem[], client: KromaClient): WatchNextItem[] {
  return watchNextEntries(items).map((entry) => watchNextItem(entry, client));
}
