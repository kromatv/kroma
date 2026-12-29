import { ItemId } from '@kromatv/client/media';
import { classes, styles, Text } from '@kromatv/ui/kit';
import type { ComponentType } from 'react';
import { useTitleCommands } from '#web/features/catalog/commands/use-title-commands.hook';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import type { TogetherAction } from '#web/features/catalog/detail/hero/hero-actions.component';
import { TitleHero } from '#web/features/catalog/detail/hero/title-hero.component';
import { AiSuggestRail } from '#web/features/catalog/detail/rails/ai-suggest-rail.component';
import { CastRail } from '#web/features/catalog/detail/rails/cast-rail.component';
import { SimilarRail } from '#web/features/catalog/detail/rails/similar-rail.component';
import { SeasonSection } from '#web/features/catalog/detail/seasons/season-section.component';
import { usePlayTitle } from '#web/features/catalog/detail/use-play-title.hook';
import {
  type TitleRequestState,
  useTitleRequest,
} from '#web/features/catalog/detail/use-title-request.hook';
import type { SimilarTarget, TitleView } from '#web/shared/lib/catalog/title-view';
import { page } from '#web/shared/ui';

const s = styles({
  page: {
    minWidth: 0,
    pb: 80,
    animationKeyframes: 'fade-in',
    animationDuration: 'var(--dur-base)',
    animationTimingFunction: 'ease',
  },
});

function RequestRefused({ reason }: Readonly<{ reason: string }>) {
  return (
    <div className={classes(page.gutter)}>
      <Text variant="label" color="dangerHover" mt={8}>
        {reason}
      </Text>
    </div>
  );
}

/** What a shell does about the item a page offers to play before it is played. */
export type AheadOfPlay = ComponentType<{ id: ItemId }>;

/** What a title's page is handed by its route. */
export type TitleDetailProps = Readonly<{
  initial: TitleView;
  season?: number;
  similar?: readonly SimilarTarget[];
  together: TogetherAction;
  /** Gets the title Play would open ready while the page is read. */
  ahead?: AheadOfPlay;
}>;

function CastOrSeasons({
  season,
  request,
  onPlay,
}: Pick<TitleDetailProps, 'season'> &
  Readonly<{ request: TitleRequestState; onPlay: (id: ItemId) => void }>) {
  if (request.view.kind === 'movie') {
    return <CastRail cast={request.view.cast} crew={request.view.crew} />;
  }
  return <SeasonSection key={season} openOn={season} request={request} onPlay={onPlay} />;
}

/** The page of a film or a show, on disk or only known to TMDB. `season` is the
 * one a show opens on, and `similar` replaces the titles `initial` lists. */
export function TitleDetail({
  initial,
  season,
  similar,
  together,
  ahead: Ahead,
}: TitleDetailProps) {
  const request = useTitleRequest(initial);
  const play = usePlayTitle();
  const { view, busy, error, onRequestClick } = request;
  const held = heldTitle(view);
  useTitleCommands(view, play);
  return (
    <main className={classes(s.page)}>
      <TitleHero
        view={view}
        busy={busy}
        onPlay={play}
        onRequest={onRequestClick}
        together={together}
      />
      {error ? <RequestRefused reason={error} /> : null}
      <CastOrSeasons season={season} request={request} onPlay={play} />
      <SimilarRail targets={similar ?? view.similar} />
      {held ? <AiSuggestRail id={ItemId.parse(held.id)} /> : null}
      {held && Ahead ? <Ahead key={held.playable.id} id={held.playable.id} /> : null}
    </main>
  );
}
