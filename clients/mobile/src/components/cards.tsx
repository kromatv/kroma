import { posterWidth, type TileHold } from '@kromatv/app';
import type { KromaClient } from '@kromatv/client';
import type { MediaCard, Show } from '@kromatv/client/media';
import { type HomeEntry, sizedImageUrl } from '@kromatv/core';
import { Box, styles, Text, VirtualRail, WatchedBadge } from '@kromatv/ui/kit';
import type { Translate } from '@kromatv/i18n';
import { useRouter } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { useGutters, usePageWidth } from '#mobile/lib/layout';
import {
  POSTER_LABEL_GROWTH,
  POSTER_LABEL_TOP,
  usePosterLabelHeight,
} from '#mobile/lib/poster-label';
import { radius, type } from '#mobile/lib/theme';
import { FadeImage } from './fade-image.component';
import type { MenuTitle } from './title-menu/menu-title';
import { TitleMenu } from './title-menu/title-menu.component';

const GAP = 12;

export interface CardModel {
  key: string;
  title: string;
  subtitle?: string;
  poster: string | null;
  route: string;
  watched?: boolean;
  held?: MenuTitle;
}

export function movieCard(item: MediaCard, client: KromaClient, width: number): CardModel {
  const title = item.metadata?.title ?? item.title;
  return {
    key: item.id,
    title,
    subtitle: item.year ? String(item.year) : undefined,
    poster: sizedImageUrl(client.media.artwork.posterFor(item), width),
    route: `/item/${item.id}`,
    held: { kind: 'movie', id: item.id, name: title },
  };
}

export function showCard(show: Show, client: KromaClient, width: number): CardModel {
  const title = show.metadata?.title ?? show.title;
  return {
    key: show.id,
    title,
    subtitle: show.year ? String(show.year) : undefined,
    poster: sizedImageUrl(client.media.artwork.showPosterFor(show), width),
    route: `/show/${show.id}`,
    held: { kind: 'show', id: show.id, name: title },
  };
}

export function sectionCard(entry: HomeEntry, client: KromaClient, width: number): CardModel {
  return entry.type === 'movie'
    ? movieCard(entry.item, client, width)
    : showCard(entry.show, client, width);
}

/** A poster's height at a width, on whole points so a grid of them stacks
 * without drift. */
export const posterHeight = (width: number): number => Math.round(width * 1.5);

const badgeSize = (width: number | '100%') =>
  typeof width === 'number' ? Math.round(Math.min(40, Math.max(24, width * 0.27))) : 32;

const spokenCard = ({ title, subtitle, watched }: CardModel, t: Translate): string =>
  [title, subtitle, watched ? t('content.watched') : ''].filter(Boolean).join(', ');

interface PosterTileProps {
  card: CardModel;
  width: number | '100%';
  labelled: boolean;
  hold?: TileHold;
}

function PosterTile({ card, width, labelled, hold }: Readonly<PosterTileProps>) {
  const t = useT();
  const router = useRouter();
  const size =
    typeof width === 'number'
      ? { width, height: posterHeight(width) }
      : { width, aspectRatio: 2 / 3 };
  return (
    <Pressable
      {...hold}
      accessibilityRole="button"
      accessibilityLabel={spokenCard(card, t)}
      onPress={() => router.push(card.route)}
      style={({ pressed }) => [{ width, opacity: pressed ? 0.75 : 1 }]}
    >
      <Box style={[size, s.art]}>
        <FadeImage
          uri={card.poster}
          seed={card.key}
          radius={radius.sm}
          noCrossFade
          style={StyleSheet.absoluteFill}
        />
        {card.watched ? <WatchedBadge size={badgeSize(width)} /> : null}
      </Box>
      {labelled ? <PosterLabel card={card} /> : null}
    </Pressable>
  );
}

export const PosterCard = memo(function PosterCard({
  card,
  width,
  labelled = false,
}: Readonly<{
  card: CardModel;
  width: number | '100%';
  labelled?: boolean;
}>) {
  const tile = { card, width, labelled };
  if (!card.held) {
    return <PosterTile {...tile} />;
  }
  return (
    <TitleMenu title={card.held} lift={labelled ? 'page' : 'bare'}>
      {(hold) => <PosterTile {...tile} hold={hold} />}
    </TitleMenu>
  );
});

function PosterLabel({ card }: Readonly<{ card: CardModel }>) {
  return (
    <Box style={s.label} h={usePosterLabelHeight()}>
      <Text lines={2} maxFontSizeMultiplier={POSTER_LABEL_GROWTH} style={s.labelTitle}>
        {card.title}
      </Text>
      {card.subtitle ? (
        <Text lines={1} maxFontSizeMultiplier={POSTER_LABEL_GROWTH} style={s.labelSub}>
          {card.subtitle}
        </Text>
      ) : null}
    </Box>
  );
}

export function MediaRail({ cards }: Readonly<{ cards: CardModel[] }>) {
  const gutters = useGutters();
  const width = posterWidth(usePageWidth());
  return (
    <VirtualRail
      data={cards}
      itemWidth={width + GAP}
      gap={GAP}
      style={{ height: Math.ceil(width * 1.5) }}
      contentStyle={gutters.style}
      renderItem={(card) => <PosterCard card={card} width="100%" />}
    />
  );
}

const s = styles({
  art: { radius: radius.sm, overflow: 'hidden' },
  label: { pt: POSTER_LABEL_TOP },
  labelTitle: { ...type.caption, color: 'text', fontWeight: '600' },
  labelSub: { ...type.small },
});
