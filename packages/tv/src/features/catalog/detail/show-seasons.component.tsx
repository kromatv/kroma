import type { Show } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { FocusSlot, styles, Text, useStyles } from '@kromatv/ui/kit';
import { creditsOnScreen } from '#tv/features/catalog/detail/billing';
import { CastRow } from '#tv/features/catalog/detail/cast-row.component';
import { SeasonEpisodes } from '#tv/features/catalog/detail/season-episodes.component';
import { SeasonRow } from '#tv/features/catalog/detail/season-row.component';
import type { ShowDetailState } from '#tv/features/catalog/detail/use-show-detail.hook';
import { useClient } from '#tv/shared/navigation/router';

interface ShowSeasonsProps {
  show: Show;
  page: ShowDetailState;
  backdrop: string;
}

function LoadStatus({ detail, error }: Readonly<Pick<ShowDetailState, 'detail' | 'error'>>) {
  const s = useStyles(sDefinition);
  const t = useT();
  if (detail) {
    return null;
  }
  return (
    <Text variant="headingTv" color="textMuted" style={s.status}>
      {error ? t('content.loadEpisodesFailed', { error }) : t('content.loadingEpisodes')}
    </Text>
  );
}

function SeasonChoice({ show, page }: Readonly<Omit<ShowSeasonsProps, 'backdrop'>>) {
  const { artwork } = useClient().media;
  const { detail, season, pickSeason } = page;
  if (!detail || detail.seasons.length < 2) {
    return null;
  }
  return (
    <SeasonRow
      seasons={detail.seasons}
      current={season?.number}
      posterFor={({ posterUrl }, width) =>
        artwork.resolve(posterUrl, width) ?? artwork.showPosterFor(show, width)
      }
      onPick={pickSeason}
    />
  );
}

/** Everything under the actions of a series page: the choice of season, its cast
 * and its episodes. Each keeps its slot while it is empty, because the remote
 * walks the slots in the order they first mounted, whichever answer lands first. */
export function ShowSeasons({ show, page, backdrop }: Readonly<ShowSeasonsProps>) {
  const { season, progress } = page;
  return (
    <>
      <LoadStatus {...page} />
      <FocusSlot>
        <SeasonChoice show={show} page={page} />
      </FocusSlot>
      <FocusSlot>
        <CastRow {...creditsOnScreen(page)} />
      </FocusSlot>
      <FocusSlot>
        {season ? (
          <SeasonEpisodes
            season={season}
            showTitle={show.title}
            progress={progress}
            backdrop={backdrop}
          />
        ) : null}
      </FocusSlot>
    </>
  );
}

const sDefinition = styles({
  status: { mt: 24, fontWeight: '400' },
});
