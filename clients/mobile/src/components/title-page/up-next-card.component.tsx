import type { MediaItem, ProgressEntry } from '@kromatv/client/media';
import { episodePlace, sizedImageUrl } from '@kromatv/core';
import { Box, Icon, styles, Text } from '@kromatv/ui/kit';
import { Pressable } from 'react-native';
import { FadeImage } from '#mobile/components/fade-image.component';
import { useT } from '#mobile/lib/i18n';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { radius, type } from '#mobile/lib/theme';
import { episodeName } from './episode-lines';
import { WatchedBar } from './watched-bar.component';

const PAD = 8;
const THUMB = 68;
const ROOM = THUMB + 2 * PAD;

type UpNextCardProps = Readonly<{ next: MediaItem; progress: ProgressEntry | undefined }>;

function UpNextArt({ next, progress }: UpNextCardProps) {
  const { artwork } = useClient().media;
  return (
    <Box>
      <FadeImage
        uri={sizedImageUrl(artwork.backdropFor(next), 480)}
        seed={next.id}
        radius={radius.sm}
        style={s.thumb}
      />
      <WatchedBar item={next} progress={progress} />
    </Box>
  );
}

/** The episode a series goes on with, played on a press. */
export function UpNextCard({ next, progress }: UpNextCardProps) {
  const t = useT();
  const { play } = usePlay();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => void play(next.id)}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]}
    >
      <UpNextArt next={next} progress={progress} />
      <Box style={s.text}>
        <Text style={s.label}>
          {[t('content.upNext'), episodePlace(t, next)].filter(Boolean).join(' · ')}
        </Text>
        <Text lines={2} style={s.title}>
          {episodeName(next)}
        </Text>
      </Box>
      <Icon name="player-play-filled" size={20} />
    </Pressable>
  );
}

/** Where the card comes, while the server is asked for the episode. */
export function UpNextRoom() {
  return <Box style={s.room} />;
}

const s = styles({
  room: { h: ROOM, bg: 'surface1', radius: radius.md },
  card: {
    row: true,
    align: 'center',
    gap: 12,
    p: PAD,
    pe: 16,
    bg: 'surface1',
    radius: radius.md,
  },
  thumb: { w: 120, h: THUMB },
  text: { flex: true, gap: 2 },
  label: { ...type.small, color: 'accentText', fontWeight: '700' },
  title: { ...type.body, fontWeight: '600' },
});
