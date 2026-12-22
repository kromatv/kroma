import type { ItemId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, classes, styles, Text, useStyles } from '@kromatv/ui/kit';
import { EpisodeRow, MissingEpisodeRow } from '#web/features/catalog/detail/episode-row.component';
import { epKey } from '#web/features/catalog/detail/episode-selection';
import { countedEpisodes, type SeasonRow } from '#web/features/catalog/detail/seasons/season-rows';
import { useWatchedShares } from '#web/features/catalog/detail/seasons/use-watched-shares.hook';
import type { TitleRequestState } from '#web/features/catalog/detail/use-title-request.hook';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import { useWatched } from '#web/shared/lib/providers/watched';
import { page } from '#web/shared/ui';

const sDefinition = styles({ countRoom: { pt: 16 } });

type Props = Readonly<{
  season: TitleSeason;
  rows: readonly SeasonRow[];
  request: TitleRequestState;
  onPlay: (id: ItemId) => void;
}>;

function EpisodeCount({ season, request }: Omit<Props, 'rows' | 'onPlay'>) {
  const pageScoped = useStyles(page);
  const s = useStyles(sDefinition);
  const t = useT();
  const { canRequest, seasons } = request.view;
  const count = countedEpisodes({ season, canRequest });
  const onPoster = seasons.length > 1 && count === season.episodeCount;
  return (
    <div className={classes(pageScoped.gutter, s.countRoom)}>
      {onPoster ? null : (
        <Text variant="meta" color="white/45" mb={20}>
          {t('content.episodeCount', { count })}
        </Text>
      )}
    </div>
  );
}

function GapRow({
  season,
  number,
  request,
}: Readonly<{ season: TitleSeason; number: number; request: TitleRequestState }>) {
  const key = epKey(season.number, number);
  return (
    <MissingEpisodeRow
      episode={number}
      listed={season.missing.find((gap) => gap.episode === number) ?? null}
      pending={season.requested || request.pendingEps.has(key)}
      selected={request.selected.has(key)}
      onToggle={() => request.toggleEpisode(season.number, number)}
    />
  );
}

/** The episodes of the season on screen: those on disk to play, and between
 * them the ones it lacks, to pick for the request bar. */
export function SeasonEpisodes({ season, rows, request, onPlay }: Props) {
  const pageScoped = useStyles(page);
  const { isWatched, toggleWatched } = useWatched();
  const watchedShare = useWatchedShares({ enabled: request.view.localId !== null });
  return (
    <>
      <EpisodeCount season={season} request={request} />
      <div className={classes(pageScoped.gutter)}>
        <Box gap={14}>
          {rows.map(({ number, held }) =>
            held ? (
              <EpisodeRow
                key={held.id}
                episode={held}
                watched={isWatched(held.id)}
                progress={watchedShare(held.id)}
                onPlay={() => onPlay(held.id)}
                onToggleWatched={() => toggleWatched(held.id)}
              />
            ) : (
              <GapRow key={`m-${number}`} season={season} number={number} request={request} />
            ),
          )}
        </Box>
      </div>
    </>
  );
}
