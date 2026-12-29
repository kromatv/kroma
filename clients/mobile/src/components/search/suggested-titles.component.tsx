import type { MediaItem } from '@kromatv/client/media';
import { sizedImageUrl } from '@kromatv/core';
import { Box, radius as cornerRadius, Icon, styles, Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';
import { FadeImage } from '#mobile/components/fade-image.component';
import { RowEnd } from '#mobile/components/row-end.component';
import { SectionTitle } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { radius, type } from '#mobile/lib/theme';

const MOST = 12;
const PLAY = 38;

/** The titles the server suggests for this profile, a dozen at most. */
export function SuggestedTitles() {
  const t = useT();
  const { query } = useClient();
  const suggested = useQuery({ ...query.playback.forYou(), staleTime: 10 * 60_000 });
  const items = (suggested.data ?? []).slice(0, MOST);
  if (items.length === 0) {
    return null;
  }
  return (
    <Box>
      <SectionTitle>{t('content.forYou')}</SectionTitle>
      {items.map((item) => (
        <SuggestedRow key={item.id} item={item} />
      ))}
    </Box>
  );
}

function SuggestedRow({ item }: Readonly<{ item: MediaItem }>) {
  const { artwork } = useClient().media;
  const router = useRouter();
  const gutters = useGutters();
  const art = artwork.backdropFor(item) ?? artwork.posterFor(item);

  return (
    <Box>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(`/item/${item.id}`)}
        style={({ pressed }) => [s.row, gutters.style, pressed && s.rowPressed]}
      >
        <FadeImage
          uri={sizedImageUrl(art, 480)}
          seed={item.id}
          radius={radius.sm}
          style={s.thumb}
        />
        <Text lines={2} style={s.title}>
          {item.metadata?.title ?? item.title}
        </Text>
        <Box w={PLAY} />
      </Pressable>
      <RowEnd style={gutters.style}>
        <PlayButton item={item} />
      </RowEnd>
    </Box>
  );
}

function PlayButton({ item }: Readonly<{ item: MediaItem }>) {
  const t = useT();
  const { play } = usePlay();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('content.play')}, ${item.metadata?.title ?? item.title}`}
      onPress={() => void play(item.id)}
      hitSlop={8}
      style={({ pressed }) => [s.play, pressed && s.playPressed]}
    >
      <Icon name="player-play-filled" size={16} />
    </Pressable>
  );
}

const s = styles({
  row: { row: true, align: 'center', gap: 12, py: 6 },
  rowPressed: { bg: 'surface1' },
  thumb: { w: 130, h: 73 },
  title: { ...type.body, flex: true, fontWeight: '600' },
  play: {
    center: true,
    w: PLAY,
    h: PLAY,
    radius: cornerRadius.search,
    border: 'textMuted',
    borderWidth: 1.5,
  },
  playPressed: { border: 'text', bg: 'surface2' },
});
