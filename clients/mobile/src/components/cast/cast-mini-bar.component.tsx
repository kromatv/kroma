// The strip above the tab bar while this phone is driving a TV.

import { useCast, useCastPosition } from '@kromatv/ui';
import { Box, growth, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { receiverIcon } from '#mobile/components/cast/receiver-face';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';

export function CastMiniBar() {
  const s = useStyles(sDefinition);

  const t = useT();
  const router = useRouter();
  const client = useClient();
  const { active, send } = useCast();

  if (!active) {
    return null;
  }

  const playing = active.nowPlaying;
  const title = playing ? (playing.item.metadata?.title ?? playing.item.title) : t('cast.idle');
  const poster = playing ? client.media.artwork.posterFor(playing.item) : null;
  const isPlaying = playing?.state === 'playing';

  return (
    <Pressable
      onPress={() => router.push('/cast')}
      style={({ pressed }) => [s.bar, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={t('cast.playingOn', { device: active.name })}
    >
      {poster ? (
        <Image source={{ uri: poster }} style={s.poster} contentFit="cover" />
      ) : (
        <Box style={[s.poster, s.posterFallback]}>
          <Icon name={receiverIcon(active)} size={18} thickness={1.8} color="textMuted" />
        </Box>
      )}
      <Box style={s.text}>
        <Text lines={1} maxFontSizeMultiplier={growth.standard} style={s.title}>
          {title}
        </Text>
        <Text lines={1} maxFontSizeMultiplier={growth.standard} style={s.device}>
          {t('cast.playingOn', { device: active.name })}
        </Text>
      </Box>
      {playing ? (
        <Pressable
          onPress={() => void send({ type: isPlaying ? 'pause' : 'resume' })}
          hitSlop={10}
          style={({ pressed }) => [s.transport, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel={t(isPlaying ? 'player.pause' : 'player.play')}
        >
          <Icon
            name={isPlaying ? 'player-pause-filled' : 'player-play-filled'}
            size={22}
            color="text"
          />
        </Pressable>
      ) : null}
      <Progress durationMs={playing?.durationMs ?? 0} />
    </Pressable>
  );
}

// A hairline of progress along the bottom edge: enough to say how far in the
// TV is without spending a row on it.
function Progress({ durationMs }: Readonly<{ durationMs: number }>) {
  const s = useStyles(sDefinition);
  const positionMs = useCastPosition();
  const progress = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;
  return (
    <Box style={s.track} pointerEvents="none">
      <Box style={[s.fill, { width: `${progress * 100}%` }]} />
    </Box>
  );
}

const sDefinition = styles({
  bar: {
    row: true,
    align: 'center',
    gap: spacing.sm,
    h: 56,
    pe: spacing.sm,
    mx: spacing.md,
    mb: spacing.xs,
    bg: 'surface3',
    radius: radius.md,
    border: 'border',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  poster: { w: 40, h: 56 },
  posterFallback: { center: true, bg: 'surface1' },
  text: { flex: true, gap: 1 },
  title: { ...type.body, color: 'text', fontWeight: '600' },
  device: { ...type.small, color: 'accentText' },
  transport: { p: 4 },
  track: { absolute: true, end: 0, bottom: 0, start: 0, h: 2, bg: 'border' },
  fill: { h: 2, bg: 'accent' },
});
