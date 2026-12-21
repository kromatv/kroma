// Series detail: hero, up-next play block, season picker, episode list. Tap an
// episode to play; long-press for its detail page. Row components live in
// components/showEpisodes.tsx.

import { ShowId } from '@kromatv/client/media';
import { ageRatingOf, seasonLabel, sizedImageUrl } from '@kromatv/core';
import { Box, Button, styles, Text, typeSpec as textRoles, useStyles } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { type ReactNode, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, type View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { CastRail, GenreChips } from '#mobile/components/detail.component';
import { DetailHero } from '#mobile/components/detail-hero.component';
import { HeroMeta } from '#mobile/components/hero-meta.component';
import { type PopoverAnchor, PopoverMenu } from '#mobile/components/popover-menu.component';
import { MoreActions } from '#mobile/components/more-actions.component';
import { MyListRound, RateRound, RoundRow } from '#mobile/components/secondary-actions.component';
import { PlayRow } from '#mobile/components/play-row.component';
import { TrailerButton } from '#mobile/components/trailer-button.component';
import { SeasonOverview } from '#mobile/components/season-overview.component';
import { EpisodeRow, SeasonDownload, UpNextCard } from '#mobile/components/show-episodes.component';
import { ExpandableText, SectionTitle } from '#mobile/components/ui';
import { UnansweredPage } from '#mobile/components/unanswered-page.component';
import { heroArtWidth } from '#mobile/lib/hero-height';
import { useShowOrKept } from '#mobile/lib/offline/kept-title.hook';
import { useT } from '#mobile/lib/i18n';
import { contentWidth, useGutters, useIsWide } from '#mobile/lib/layout';
import { useModuleEntries } from '#mobile/lib/module-entries.hook';
import { routeParam } from '#mobile/lib/nav';
import { usePlay } from '#mobile/lib/play.hook';
import { reportRoute } from '#mobile/lib/report-route';
import { useClient } from '#mobile/lib/session';
import { spacing, type } from '#mobile/lib/theme';
import { titleLogo } from '#mobile/lib/title-logo';

const FIRST_SEASON = { number: 1 };

export default function ShowRoute() {
  const id = routeParam(useLocalSearchParams<{ id?: string }>().id);
  return id ? <ShowDetail id={ShowId.parse(id)} /> : <Redirect href="/" />;
}

function WithSeasons({
  seasons,
  children,
}: Readonly<{ seasons: readonly unknown[]; children: ReactNode }>) {
  return seasons.length > 0 ? children : null;
}

function ShowDetail({ id }: Readonly<{ id: ShowId }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const client = useClient();
  const router = useRouter();
  const { play } = usePlay();
  const frame = useWindowDimensions();
  const wide = useIsWide();
  // Landscape-safe page gutters (grow past spacing.md to clear the notch).
  const gutterPad = useGutters().style;
  const [seasonIdx, setSeasonIdx] = useState(0);
  const [seasonAnchor, setSeasonAnchor] = useState<PopoverAnchor | null>(null);
  const seasonButtonRef = useRef<View>(null);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });

  const detail = useQuery(client.query.media.show(id));
  const kept = useShowOrKept(id, detail);
  const upNext = useQuery({ ...client.query.playback.upNext(id), staleTime: 30_000 });
  const progress = useQuery({ ...client.query.playback.progress(), staleTime: 30_000 });
  const watched = useQuery({ ...client.query.playback.watched(), staleTime: 60_000 });
  const modules = useModuleEntries('show', id);

  if (kept === undefined) {
    return <UnansweredPage lookup={detail} />;
  }

  const { show, seasons } = kept;
  const season = seasons[Math.min(seasonIdx, seasons.length - 1)];
  const backdrop = sizedImageUrl(
    client.media.artwork.backdropFor(show) ?? client.media.artwork.showPosterFor(show),
    heroArtWidth(frame),
  );
  const title = show.metadata?.title ?? show.title;
  const next = upNext.data?.item;
  const progressById = new Map((progress.data ?? []).map((p) => [p.itemId, p]));
  const watchedIds = new Set(watched.data ?? []);
  const nextProgress = next ? progressById.get(next.id) : undefined;
  const nextTotal = nextProgress?.durationMs ?? next?.durationMs ?? 0;
  const nextFrac =
    nextProgress && nextTotal > 0 ? Math.min(1, nextProgress.positionMs / nextTotal) : 0;
  const cast = show.metadata?.cast ?? season?.cast ?? [];
  const episodeKey = upNext.data?.resume ? 'player.resumeEpisode' : 'player.playEpisode';
  const playLabel =
    next?.season != null && next.episode != null
      ? t(episodeKey, { season: next.season, episode: next.episode })
      : t('player.play');

  return (
    <Animated.ScrollView
      style={s.screen}
      contentContainerStyle={{ paddingBottom: spacing.xl }}
      onScroll={onScroll}
      scrollEventThrottle={16}
    >
      <DetailHero
        scrollY={scrollY}
        art={backdrop}
        seed={show.id}
        title={title}
        logo={titleLogo(client.media.artwork, show)}
        meta={
          <HeroMeta
            facts={[show.year, t('content.seasonCount', { count: show.seasonCount })]}
            rating={show.metadata?.rating}
            ageRating={ageRatingOf(show.metadata)}
            badge={show.video?.hdr ? 'HDR' : null}
          />
        }
      />

      {(() => {
        const info = (
          <>
            {next ? (
              <PlayRow item={next} title={title}>
                <Button
                  icon="player-play-filled"
                  label={playLabel}
                  onPress={() => void play(next.id)}
                />
              </PlayRow>
            ) : null}
            <RoundRow>
              <MyListRound id={show.id} />
              <RateRound id={show.id} />
              <TrailerButton shape="round" kind="tv" tmdbId={show.metadata?.tmdbId} title={title} />
              <MoreActions
                title={title}
                entries={[
                  {
                    key: 'report',
                    icon: 'flag',
                    label: t('report.action'),
                    onSelect: () => router.push(reportRoute('show', show.id, title)),
                  },
                  ...modules,
                ]}
              />
            </RoundRow>

            {next ? <UpNextCard next={next} frac={nextFrac} /> : null}

            {show.metadata?.overview ? (
              <ExpandableText>{show.metadata.overview}</ExpandableText>
            ) : null}
            <GenreChips meta={show.metadata} />
          </>
        );

        const episodesPane = (
          <>
            <Box style={[s.tabsRow, wide ? s.tabsRowWide : gutterPad]}>
              <Box style={s.tabActive}>
                <Text style={s.tabActiveText}>{t('content.episodes')}</Text>
              </Box>
            </Box>

            <Box style={[s.seasonHeader, !wide && gutterPad]}>
              <Button
                ref={seasonButtonRef}
                variant="glass"
                size="sm"
                iconRight="chevron-down"
                label={seasonLabel(t, season ?? FIRST_SEASON)}
                onPress={() =>
                  seasonButtonRef.current?.measureInWindow(
                    (x: number, y: number, w: number, h: number) =>
                      setSeasonAnchor({ x, y, width: w, height: h }),
                  )
                }
              />
              <SeasonDownload episodes={season?.episodes ?? []} />
            </Box>

            <Box style={[s.episodes, !wide && gutterPad]}>
              <SeasonOverview season={season} />
              {(season?.episodes ?? []).map((ep) => (
                <EpisodeRow
                  key={ep.id}
                  episode={ep}
                  progress={progressById.get(ep.id)}
                  watched={watchedIds.has(ep.id)}
                />
              ))}
            </Box>
          </>
        );

        const episodes = <WithSeasons seasons={seasons}>{episodesPane}</WithSeasons>;
        return wide ? (
          <Box style={[s.split, gutterPad]}>
            <Box style={s.splitInfo}>{info}</Box>
            <Box style={s.splitEpisodes}>{episodes}</Box>
          </Box>
        ) : (
          <>
            <Box style={[s.body, gutterPad]}>{info}</Box>
            {episodes}
          </>
        );
      })()}

      {cast.length > 0 ? (
        <Box style={{ marginTop: spacing.lg }}>
          <SectionTitle>{t('content.cast')}</SectionTitle>
          <CastRail cast={cast} />
        </Box>
      ) : null}

      <PopoverMenu
        visible={seasonAnchor !== null}
        anchor={seasonAnchor}
        onClose={() => setSeasonAnchor(null)}
        items={seasons.map((entry, i) => ({
          key: String(entry.number),
          label: seasonLabel(t, entry),
          detail: t('content.episodeCount', { count: entry.episodes.length }),
          active: i === seasonIdx,
          onPress: () => setSeasonIdx(i),
        }))}
      />
    </Animated.ScrollView>
  );
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
  body: { gap: spacing.md, pt: spacing.md },
  tabsRow: {
    row: true,
    mt: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'border',
  },
  tabActive: { pb: 8, borderBottomWidth: 3, borderBottomColor: 'accent' },
  tabActiveText: { ...type.section, fontSize: textRoles.body.size },
  seasonHeader: { row: true, between: true, align: 'center', mt: spacing.md, mb: spacing.sm },
  episodes: { gap: 4 },
  split: { row: true, align: 'flex-start', gap: spacing.lg, pt: spacing.md },
  splitInfo: { flex: 2, gap: spacing.md, maxW: contentWidth.form },
  splitEpisodes: { flex: 3, maxW: contentWidth.list },
  tabsRowWide: { mt: 0 },
});
