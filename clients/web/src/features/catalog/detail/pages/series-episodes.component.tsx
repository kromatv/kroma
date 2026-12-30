import { useSeasonFeed } from '@kromatv/app';
import type { ItemId } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { Box, Button, classes, styles, Text } from '@kromatv/ui/kit';
import { ListEnd } from '#web/features/catalog/detail/pages/list-end.component';
import { SeriesSeason } from '#web/features/catalog/detail/pages/series-season.component';
import { SeasonSwitcher } from '#web/features/catalog/detail/season-switcher.component';
import { RequestBar } from '#web/features/catalog/detail/seasons/request-bar.component';
import { seasonRows } from '#web/features/catalog/detail/seasons/season-rows';
import type { TitleRequestState } from '#web/features/catalog/detail/use-title-request.hook';
import { EPISODES_ANCHOR } from '#web/shared/lib/catalog/show-search';
import type { TitleSeason } from '#web/shared/lib/catalog/title-seasons';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { page } from '#web/shared/ui';

const s = styles({
  section: { mt: 40, '@lg': { mt: 56 } },
  head: { row: true, wrap: true, align: 'center', justify: 'space-between', gap: 12, mb: 14 },
  seasons: { gap: 56, mt: 28 },
});

/** The seasons with something to play, or that the viewer may ask for. */
const listedIn = ({ seasons, canRequest }: TitleView) =>
  seasons.filter((season) => canRequest || season.episodes.length > 0);

const ownBanner = ({ bannerUrl }: TitleSeason, seasons: readonly TitleSeason[]) =>
  seasons.filter((other) => other.bannerUrl === bannerUrl).length === 1 ? bannerUrl : null;

/** The way past the list: what follows it, by name, and how to go there. */
export interface PastEpisodes {
  label: string;
  go: () => void;
}

function EpisodesHead({ past }: Readonly<{ past: PastEpisodes | null }>) {
  const t = useT();
  return (
    <div className={classes(page.gutter)}>
      <Box style={s.head}>
        <h2>
          <Text variant="h2">{t('content.episodes')}</Text>
        </h2>
        {past ? (
          <Button
            variant="ghost"
            size="sm"
            iconRight="arrow-down"
            label={past.label}
            onPress={past.go}
          />
        ) : null}
      </Box>
    </div>
  );
}

type SeriesEpisodesProps = Readonly<{
  request: TitleRequestState;
  /** The season the list begins with. */
  opensOn: number | null;
  onPlay: (id: ItemId) => void;
  /** Null where nothing follows the list. */
  past: PastEpisodes | null;
}>;

function useEpisodeList({ view, clearSelection }: TitleRequestState, opensOn: number | null) {
  const seasons = listedIn(view);
  const { pick, ...feed } = useSeasonFeed(seasons, {
    opensOn,
    linesOf: (season) => seasonRows({ season, canRequest: view.canRequest }).length,
  });
  const begin = (number: number) => {
    clearSelection();
    pick(number);
  };
  return { ...feed, seasons, begin };
}

/** Every episode of a series in one list: a season follows the one before it as the viewer scrolls,
 *  and a poster begins the list at its season. */
export function SeriesEpisodes({ request, opensOn, onPlay, past }: SeriesEpisodesProps) {
  const { seasons, drawn, isWhole, goOn, begin } = useEpisodeList(request, opensOn);
  const [first] = drawn;
  if (!first) {
    return null;
  }
  const several = seasons.length > 1;
  return (
    <section id={EPISODES_ANCHOR} className={classes(s.section)}>
      <EpisodesHead past={several ? past : null} />
      {several ? <SeasonSwitcher seasons={seasons} current={first.number} onPick={begin} /> : null}
      <Box style={s.seasons}>
        {drawn.map((season) => (
          <SeriesSeason
            key={season.number}
            season={season}
            banner={ownBanner(season, seasons)}
            request={request}
            onPlay={onPlay}
          />
        ))}
      </Box>
      {isWhole ? null : <ListEnd key={drawn.length} onNear={goOn} />}
      <RequestBar request={request} />
    </section>
  );
}
