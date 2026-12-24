import type { MediaItem } from '@kromatv/client/media';
import { episodeTag, sizedImageUrl } from '@kromatv/core';
import { Box, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Pressable, ScrollView } from 'react-native';
import { FadeImage } from '#mobile/components/fade-image.component';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';
import { ownTitle } from './title-lines';

const MOST_SHOWN = 8;

type RelatedProps = Readonly<{ item: MediaItem; onPlay: (item: MediaItem) => void }>;

function NextEpisode({ item, onPlay }: RelatedProps) {
  const s = useStyles(definition);
  const t = useT();
  const client = useClient();
  return (
    <Box style={s.nextSection}>
      <Text style={s.sectionTitle}>{t('player.upNextTitle')}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('player.nextEpisode')}
        onPress={() => onPlay(item)}
        style={({ pressed }) => [s.next, pressed && s.pressed]}
      >
        <FadeImage
          seed={item.id}
          uri={sizedImageUrl(client.media.artwork.backdropFor(item), 320)}
          style={s.nextArt}
          radius={radius.sm}
        />
        <Box style={s.nextText}>
          <Text style={s.episode}>{episodeTag(item)}</Text>
          <Text lines={2} style={s.cardTitle}>
            {ownTitle(item)}
          </Text>
        </Box>
        <Icon name="player-play-filled" size={20} color="text" />
      </Pressable>
    </Box>
  );
}

function SimilarCard({ item, onPlay }: RelatedProps) {
  const s = useStyles(definition);
  const t = useT();
  const client = useClient();
  const title = ownTitle(item);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t('player.play')} ${title}`}
      onPress={() => onPlay(item)}
      style={s.card}
    >
      <FadeImage
        seed={item.id}
        uri={sizedImageUrl(client.media.artwork.posterFor(item), 240)}
        style={s.poster}
        radius={radius.sm}
      />
      <Text lines={2} style={s.cardTitle}>
        {title}
      </Text>
      {item.year ? <Text style={s.year}>{item.year}</Text> : null}
    </Pressable>
  );
}

/** What to watch after a title: the episode that follows it, else the titles
 * like it. */
export function PlayerRelated({
  next,
  similar,
  onPlay,
}: Readonly<{
  next?: MediaItem | null;
  similar: MediaItem[];
  onPlay: (item: MediaItem) => void;
}>) {
  const s = useStyles(definition);
  const t = useT();
  if (next) {
    return <NextEpisode item={next} onPlay={onPlay} />;
  }
  if (similar.length === 0) {
    return null;
  }
  return (
    <Box style={s.section}>
      <Text style={[s.sectionTitle, s.inset]}>{t('content.similarTitles')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.rail}>
        {similar.slice(0, MOST_SHOWN).map((item) => (
          <SimilarCard key={item.id} item={item} onPlay={onPlay} />
        ))}
      </ScrollView>
    </Box>
  );
}

const definition = styles({
  section: { gap: spacing.sm + spacing.xs },
  sectionTitle: { ...type.section },
  inset: { px: spacing.md },
  rail: { px: spacing.md, gap: spacing.sm + spacing.xs },
  card: { w: 112, gap: spacing.xs },
  poster: { w: 112, h: 168 },
  cardTitle: { ...type.caption, color: 'text', fontWeight: '600' },
  year: { ...type.small },
  nextSection: { px: spacing.md, gap: spacing.sm + spacing.xs },
  next: {
    row: true,
    align: 'center',
    gap: spacing.sm + spacing.xs,
    p: spacing.sm + spacing.xs,
    radius: radius.lg,
    bg: 'surface1',
  },
  nextArt: { w: 104, h: 62 },
  nextText: { flex: true, minW: 0, gap: spacing.xs },
  episode: { ...type.small },
  pressed: { bg: 'surface2' },
});
