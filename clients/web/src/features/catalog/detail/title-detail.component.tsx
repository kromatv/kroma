import { ItemId } from '@kromatv/client/media';
import { classes, styles, Text, useStyles } from '@kromatv/ui/kit';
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

const sDefinition = styles({
  page: {
    minWidth: 0,
    pb: 80,
    animationKeyframes: 'fade-in',
    animationDuration: '400ms',
    animationTimingFunction: 'ease',
  },
});

function RequestRefused({ reason }: Readonly<{ reason: string }>) {
  const pageScoped = useStyles(page);
  return (
    <div className={classes(pageScoped.gutter)}>
      <Text variant="label" color="dangerHover" mt={8}>
        {reason}
      </Text>
    </div>
  );
}

type Props = Readonly<{
  initial: TitleView;
  season?: number;
  similar?: readonly SimilarTarget[];
  together: TogetherAction;
}>;

function CastOrSeasons({
  season,
  request,
  onPlay,
}: Pick<Props, 'season'> & Readonly<{ request: TitleRequestState; onPlay: (id: ItemId) => void }>) {
  if (request.view.kind === 'movie') {
    return <CastRail cast={request.view.cast} />;
  }
  return <SeasonSection key={season} openOn={season} request={request} onPlay={onPlay} />;
}

/** The page of a film or a show, on disk or only known to TMDB. `season` is the
 * one a show opens on, and `similar` replaces the titles `initial` lists. */
export function TitleDetail({ initial, season, similar, together }: Props) {
  const s = useStyles(sDefinition);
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
    </main>
  );
}
