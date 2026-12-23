import type { MediaItem, SearchHit, Show, SubjectId } from '@kromatv/client/media';
import { episodeTag, titleRuntime } from '@kromatv/core';
import type { useT } from '@kromatv/ui';
import type { useTitleActions } from '#web/features/catalog/commands/use-title-actions.hook';
import { EPISODES_ANCHOR } from '#web/shared/lib/catalog/show-search';
import type { CommandActionDef, CommandDef } from '#web/shared/lib/commands/command-menu';
import type { useAuth } from '#web/shared/lib/providers/auth';

const POSTER_WIDTH = 60;

export interface TitleCommandContext {
  t: ReturnType<typeof useT>;
  artwork: ReturnType<typeof useAuth>['client']['media']['artwork'];
  isWatched: (id: SubjectId) => boolean;
  actions: ReturnType<typeof useTitleActions>;
}

const line = (...parts: readonly (string | null | undefined)[]) =>
  parts.filter(Boolean).join(' · ');

function yearOf({ year, metadata }: Pick<Show, 'year' | 'metadata'>): string | undefined {
  return year?.toString() ?? metadata?.releaseDate?.slice(0, 4);
}

const seen = (id: SubjectId, { t, isWatched }: TitleCommandContext) =>
  isWatched(id) ? t('content.watched') : undefined;

const playOf = ({ id }: MediaItem, { t }: TitleCommandContext): CommandActionDef => ({
  label: t('content.play'),
  icon: 'player-play',
  to: '/watch/$id',
  params: { id },
});

function showCommand(show: Show, context: TitleCommandContext): CommandDef {
  const { t, artwork, actions } = context;
  const seasons = t('content.seasonCount', { count: show.seasonCount });
  return {
    id: `title:${show.id}`,
    label: show.title,
    subtitle: line(t('content.series'), yearOf(show), seasons),
    meta: seen(show.id, context),
    icon: 'device-tv',
    image: artwork.showPosterFor(show, POSTER_WIDTH),
    to: '/shows/$id',
    params: { id: show.id },
    actions: [actions.list(show.id), actions.watched(show.id), actions.notInterested(show.id)],
  };
}

function movieCommand(item: MediaItem, context: TitleCommandContext): CommandDef {
  const { t, artwork, actions } = context;
  const kind = item.kind === 'movie' ? t('content.film') : null;
  return {
    id: `title:${item.id}`,
    label: item.title,
    subtitle: line(kind, yearOf(item), titleRuntime(t, item)),
    meta: seen(item.id, context),
    icon: 'movie',
    image: artwork.posterFor(item, POSTER_WIDTH),
    to: '/movies/$id',
    params: { id: item.id },
    actions: [
      playOf(item, context),
      actions.list(item.id),
      actions.watched(item.id),
      actions.notInterested(item.id),
    ],
  };
}

function episodeTarget({ id, showId, season }: MediaItem, { t }: TitleCommandContext) {
  if (!showId) {
    return { to: '/movies/$id', params: { id } } as const;
  }
  return {
    primaryLabel: t('commands.actionOpenShow'),
    to: '/shows/$id',
    params: { id: showId },
    search: season === null ? undefined : { season },
    hash: EPISODES_ANCHOR,
  } as const;
}

function episodeCommand(item: MediaItem, context: TitleCommandContext): CommandDef {
  const { artwork, actions } = context;
  return {
    id: `title:${item.id}`,
    label: item.episodeTitle ?? item.title,
    subtitle: line(item.showTitle, episodeTag(item)),
    meta: seen(item.id, context),
    icon: 'device-tv',
    image: artwork.posterFor(item, POSTER_WIDTH),
    actions: [playOf(item, context), actions.watched(item.id)],
    ...episodeTarget(item, context),
  };
}

/** The row of the command menu for a title a search found: a film and a show
 *  open their own page, an episode its show, on its season. */
export function titleCommand(hit: SearchHit, context: TitleCommandContext): CommandDef {
  if (hit.type === 'show') {
    return showCommand(hit.show, context);
  }
  return hit.type === 'episode'
    ? episodeCommand(hit.item, context)
    : movieCommand(hit.item, context);
}
