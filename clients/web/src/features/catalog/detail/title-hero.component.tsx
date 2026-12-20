import { RequestStatusChip } from '@kromatv/admin';
import type { ItemId, MediaItem, SubjectId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';
import type { ComponentType } from 'react';
import {
  audioFlagLabel,
  audioString,
  DetailHero,
  langName,
  qualityBadges,
  subString,
} from '#web/features/catalog/detail/detail.component';
import { ReportDialog } from '#web/features/catalog/detail/report-dialog.component';
import { TitleMore } from '#web/features/catalog/detail/title-more.component';
import { RateButton } from '#web/features/catalog/detail/title-rate.component';
import { savedTitleId } from '#web/shared/lib/catalog/saved-title-id';
import { runtimeText, type TitleView, tmdbMetaLine } from '#web/shared/lib/catalog/title-view';

/** What a shell draws beside Play to watch the title's playable item with
 *  other people. A title page without one offers nothing there. */
export type TogetherAction = ComponentType<{ item: MediaItem; title: string }>;

export function TitleHero({
  view,
  owned,
  localId,
  busy,
  overline,
  isWatched,
  toggleWatched,
  inList,
  toggleList,
  onPlay,
  onRequest,
  onBack,
  together: Together,
}: Readonly<{
  view: TitleView;
  owned: boolean;
  localId: string | null | undefined;
  busy: boolean;
  overline: string;
  isWatched: (id: SubjectId) => boolean;
  toggleWatched: (id: SubjectId) => void;
  inList: (id: SubjectId) => boolean;
  toggleList: (id: SubjectId) => void;
  onPlay: (id: ItemId) => void;
  onRequest: () => void;
  onBack: () => void;
  together?: TogetherAction;
}>) {
  const t = useT();
  const playable = owned ? view.playable : null;
  const listId = savedTitleId(view.kind, localId, view.tmdbId);
  const held = owned ? localId : null;
  const listState: {
    watched?: { on: boolean; toggle: () => void };
    inList?: boolean;
    onToggleList?: () => void;
  } = {};
  if (listId) {
    listState.watched = { on: isWatched(listId), toggle: () => toggleWatched(listId) };
    listState.inList = inList(listId);
    listState.onToggleList = () => toggleList(listId);
  }
  const trackInfo: { audio?: string; subtitles?: string } = playable
    ? { audio: audioString(t, playable), subtitles: subString(t, playable) }
    : {};
  return (
    <DetailHero
      art={{
        id: localId ?? String(view.tmdbId ?? view.title),
        backdrop: view.backdrop,
        poster: view.poster,
      }}
      overline={overline}
      title={view.title}
      originalTitle={view.originalTitle}
      rating={view.rating}
      ageRating={view.ageRating}
      meta={metaLine(t, view)}
      badges={view.video ? qualityBadges(view.video) : []}
      audioFlag={owned ? audioFlagLabel(t, view.playable) : null}
      directors={view.directors}
      studios={view.studios}
      countries={view.countries}
      originalLanguage={view.originalLanguage}
      tags={view.tags}
      tagline={view.tagline}
      overview={view.overview}
      audio={trackInfo.audio}
      subtitles={trackInfo.subtitles}
      playable={playable}
      playLabel={view.playLabel ?? undefined}
      themeUrl={view.themeUrl}
      inList={listState.inList}
      onToggleList={listState.onToggleList}
      togetherAction={
        playable && Together ? <Together item={playable} title={view.title} /> : undefined
      }
      primaryAction={
        owned ? undefined : <RequestCta view={view} busy={busy} onRequest={onRequest} />
      }
      rateAction={<RateButton kind={view.kind} localId={held} />}
      moreAction={
        <TitleMore
          view={view}
          localId={held}
          watched={listState.watched}
          castItemId={playable?.id}
          onReport={reportOf(view, held)}
        />
      }
      onBack={onBack}
      onPlay={playable ? () => onPlay(playable.id) : undefined}
    />
  );
}

function reportOf(view: TitleView, localId: string | null | undefined) {
  if (!localId) {
    return undefined;
  }
  return () =>
    void ReportDialog.call({
      subjectKind: view.kind,
      subjectId: localId,
      subjectTitle: view.title,
    });
}

function RequestCta({
  view,
  busy,
  onRequest,
}: Readonly<{ view: TitleView; busy: boolean; onRequest: () => void }>) {
  const t = useT();
  if (view.requestStatus && view.requestStatus !== 'denied') {
    return (
      <RequestStatusChip
        status={view.requestStatus}
        variant="hero"
        progress={view.requestProgress}
      />
    );
  }
  if (!view.canRequest) {
    return null;
  }
  return (
    <Button
      icon="plus"
      label={view.kind === 'show' ? t('discover.requestShow') : t('discover.request')}
      onPress={onRequest}
      loading={busy}
    />
  );
}

function metaLine(t: ReturnType<typeof useT>, view: TitleView): string {
  if (view.kind === 'show') {
    const episodes = view.seasons.reduce((n, s) => n + (s.episodes.length || s.episodeCount), 0);
    return [
      view.year ? String(view.year) : null,
      t('content.seasonCount', { count: view.seasons.length }),
      t('content.episodeCount', { count: episodes }),
      runtimeText(t, view.runtimeMin),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (view.playable) {
    return [
      view.year ? String(view.year) : null,
      runtimeText(t, view.runtimeMin),
      langName(t, view.playable.audio?.language),
    ]
      .filter(Boolean)
      .join(' · ');
  }
  return tmdbMetaLine(t, view.year, view.runtimeMin);
}
