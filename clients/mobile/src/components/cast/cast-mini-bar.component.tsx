import type { CastNowPlaying, CastReceiver } from '@kromatv/client/cast';
import { entryTitle } from '@kromatv/core';
import { useCallNow } from '@kromatv/core/react';
import { useCast, useCastPosition } from '@kromatv/ui';
import { Box, growth, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, type PressableProps, StyleSheet } from 'react-native';
import { receiverIcon } from '#mobile/components/cast/receiver-face';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';

/** The strip above the tab bar while this phone is driving a television: a
 *  press opens the remote. */
export function CastMiniBar() {
  const s = useStyles(sDefinition);
  const t = useT();
  const router = useRouter();
  const { active } = useCast();

  if (!active) {
    return null;
  }

  const { nowPlaying } = active;
  const device = t('cast.playingOn', { device: active.name });
  return (
    <Pressable
      onPress={() => router.push('/cast')}
      style={({ pressed }) => [s.bar, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={device}
    >
      <Poster receiver={active} />
      <Box style={s.text}>
        <Text lines={1} maxFontSizeMultiplier={growth.standard} style={s.title}>
          {nowPlaying ? entryTitle({ type: 'movie', item: nowPlaying.item }) : t('cast.idle')}
        </Text>
        <Text lines={1} maxFontSizeMultiplier={growth.standard} style={s.device}>
          {device}
        </Text>
      </Box>
      <Talking />
      {nowPlaying ? <Transport playing={nowPlaying} /> : null}
      <Progress durationMs={nowPlaying?.durationMs ?? 0} />
    </Pressable>
  );
}

function Poster({ receiver }: Readonly<{ receiver: CastReceiver }>) {
  const s = useStyles(sDefinition);
  const { artwork } = useClient().media;
  const poster = receiver.nowPlaying ? artwork.posterFor(receiver.nowPlaying.item) : null;

  if (poster) {
    return <Image source={{ uri: poster }} style={s.poster} contentFit="cover" />;
  }
  return (
    <Box style={[s.poster, s.posterFallback]}>
      <Icon name={receiverIcon(receiver)} size={18} thickness={1.8} color="textMuted" />
    </Box>
  );
}

const PAUSE = { command: 'pause', label: 'player.pause', icon: 'player-pause-filled' } as const;
const RESUME = { command: 'resume', label: 'player.play', icon: 'player-play-filled' } as const;

function Transport({ playing }: Readonly<{ playing: CastNowPlaying }>) {
  const t = useT();
  const { send } = useCast();
  const { command, label, icon } = playing.state === 'playing' ? PAUSE : RESUME;

  return (
    <StripButton onPress={() => void send({ type: command })} accessibilityLabel={t(label)}>
      <Icon name={icon} size={22} color="text" />
    </StripButton>
  );
}

function Talking() {
  const t = useT();
  const { call, state } = useCallNow();
  if (!call || state.mic !== 'on') {
    return null;
  }
  return (
    <StripButton
      onPress={() => call.mute()}
      accessibilityLabel={t('together.mic.label')}
      accessibilityState={{ selected: true }}
    >
      <Icon name="microphone" size={22} color="accent" />
    </StripButton>
  );
}

interface StripButtonProps extends Pick<
  PressableProps,
  'onPress' | 'accessibilityLabel' | 'accessibilityState'
> {
  children: ReactNode;
}

function StripButton(props: Readonly<StripButtonProps>) {
  const s = useStyles(sDefinition);
  return (
    <Pressable
      {...props}
      hitSlop={10}
      style={({ pressed }) => [s.transport, pressed && { opacity: 0.7 }]}
      accessibilityRole="button"
    />
  );
}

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
