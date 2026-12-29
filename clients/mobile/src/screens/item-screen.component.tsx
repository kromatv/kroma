import { posterWidth } from '@kromatv/app';
import type { ItemId, MediaItem, ProgressEntry } from '@kromatv/client/media';
import { previewedTitle } from '@kromatv/ui';
import { ageRatingOf, qualityBadge, resumeSeconds, titleRuntime } from '@kromatv/core';
import { Box, styles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { MediaRail, movieCard } from '#mobile/components/cards';
import { DetailActions } from '#mobile/components/detail-actions.component';
import { HeroMeta } from '#mobile/components/hero-meta.component';
import { CastSection } from '#mobile/components/title-page/cast-section.component';
import { episodeContext } from '#mobile/components/title-page/episode-lines';
import { useItemPage } from '#mobile/components/title-page/item-page.hook';
import { itemPlayLabel } from '#mobile/components/title-page/play-label';
import { TitleAbout } from '#mobile/components/title-page/title-about.component';
import { TitlePage } from '#mobile/components/title-page/title-page.component';
import { SectionTitle } from '#mobile/components/ui';
import { UnansweredPage } from '#mobile/components/unanswered-page.component';
import { useT } from '#mobile/lib/i18n';
import { SplitColumns, useGutters } from '#mobile/lib/layout';
import { usePlay } from '#mobile/lib/play.hook';
import { reportRoute } from '#mobile/lib/report-route';
import { useClient } from '#mobile/lib/session';
import { spacing } from '#mobile/lib/theme';
import { titleLogo } from '#mobile/lib/title-logo';
import { ReadyToPlay } from '#mobile/player/ahead/ready-to-play.component';

type ItemPageProps = Readonly<
  Omit<ReturnType<typeof useItemPage>, 'lookup' | 'media'> & { media: MediaItem }
>;

type ItemActionsProps = Readonly<{
  media: MediaItem;
  title: string;
  listed: MediaItem | undefined;
  isAwaited: boolean;
  progress: ProgressEntry | null | undefined;
  mark: ItemPageProps['mark'];
}>;

function ItemMeta({ media }: Readonly<{ media: MediaItem }>) {
  const t = useT();
  return (
    <HeroMeta
      facts={[media.year, titleRuntime(t, media)]}
      rating={media.metadata?.rating}
      ageRating={ageRatingOf(media.metadata)}
      badge={qualityBadge(media)}
    />
  );
}

function ItemActions({ media, title, progress, mark, ...served }: ItemActionsProps) {
  const t = useT();
  const router = useRouter();
  const { play, device } = usePlay();
  const resumeSec = resumeSeconds(progress, media.durationMs);
  const kind = media.kind === 'episode' ? 'episode' : 'movie';
  return (
    <DetailActions
      playLabel={itemPlayLabel(t, { device: device?.name, resumeSec })}
      onPlay={() => void play(media.id, resumeSec * 1000)}
      watched={mark.watched}
      onToggleWatched={mark.toggle}
      onReport={() => router.push(reportRoute(kind, media.id, title))}
      item={media}
      {...served}
    />
  );
}

function SimilarSection({ titles }: Readonly<{ titles: MediaItem[] }>) {
  const t = useT();
  const client = useClient();
  const width = posterWidth(useWindowDimensions().width);
  if (titles.length === 0) {
    return null;
  }
  return (
    <Box>
      <SectionTitle>{t('content.similarTitles')}</SectionTitle>
      <MediaRail cards={titles.map((title) => movieCard(title, client, width))} />
    </Box>
  );
}

function ItemPage({ media, similar, ...page }: ItemPageProps) {
  const { artwork } = useClient().media;
  const gutters = useGutters();
  const title = media.metadata?.title ?? media.title;
  return (
    <TitlePage
      art={artwork.backdropFor(media) ?? artwork.posterFor(media)}
      seed={media.id}
      clip={previewedTitle(media)}
      title={title}
      logo={titleLogo(artwork, media)}
      context={episodeContext(media)}
      meta={<ItemMeta media={media} />}
    >
      <SplitColumns
        style={[s.body, gutters.style]}
        left={<ItemActions {...page} media={media} title={title} />}
        right={<TitleAbout meta={media.metadata} />}
      />
      <CastSection cast={media.metadata?.cast} crew={media.metadata?.crew} />
      <SimilarSection titles={similar} />
    </TitlePage>
  );
}

/** A film or an episode: what plays it, what it is about, and what is like it. */
export function ItemScreen({ id }: Readonly<{ id: ItemId }>) {
  const { lookup, media, ...page } = useItemPage(id);
  if (media === undefined) {
    return <UnansweredPage lookup={lookup} />;
  }
  return (
    <>
      <ReadyToPlay id={id} />
      <ItemPage {...page} media={media} />
    </>
  );
}

const s = styles({
  body: { gap: spacing.lg, pt: spacing.md },
});
