import type { PlaybackSession } from '@kromatv/client/admin';
import { posterGradient, resolveImageUrl } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useAdminHost } from '@kromatv/module-sdk';
import { type StoryboardTile, useStoryboard, useT } from '@kromatv/ui';
import {
  Avatar,
  Box,
  type ColorValue,
  Dialog,
  Divider,
  Field,
  gradient,
  Icon,
  IconButton,
  Img,
  Row,
  Surface,
  Text,
  styles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { createCallable } from 'react-call';
import { Image } from 'react-native';
import {
  SessionProgress,
  SessionStats,
} from '#admin/features/dashboard/dashboard-session-stats.component';
import { PillDot } from '#admin/shared/pills/pill.component';

const THUMB_W = 132;

// The current storyboard frame when the sheet is ready, else the item poster,
// else a title-seeded gradient.
function NowPlayingThumb({ s }: Readonly<{ s: PlaybackSession }>) {
  const { client, apiBase } = useAdminHost();

  // Never kick/await lazy ffmpeg generation just to paint a 132px thumb: fetch
  // once and only use the sheet if it already exists (else poster / gradient).
  const story = useStoryboard(client, s.itemId, { generate: false });
  const [posterFailed, setPosterFailed] = useState(false);
  const frame = story.tile(s.positionMs / 1000, THUMB_W);
  const poster = resolveImageUrl(apiBase, client.media.artwork.posterUrl(s.itemId));

  return (
    <Box w={THUMB_W} aspect={16 / 9} shrink={0} self="flex-start" radius="xs" overflow="hidden">
      <Box fill style={gradient(posterGradient(s.title))} />
      {posterFailed ? null : (
        <Img src={poster} fit="cover" fill onError={() => setPosterFailed(true)} />
      )}
      {frame ? <StoryboardFrame tile={frame} /> : null}
    </Box>
  );
}

function StoryboardFrame({ tile }: Readonly<{ tile: StoryboardTile }>) {
  return (
    <Box fill overflow="hidden">
      <Image
        source={{ uri: tile.sheet }}
        resizeMode="stretch"
        style={{
          position: 'absolute',
          start: tile.offsetX,
          top: tile.offsetY,
          width: tile.sheetWidth,
          height: tile.sheetHeight,
          transformOrigin: '0 0',
          transform: [{ scale: tile.scale }],
        }}
      />
    </Box>
  );
}

function transportTone(state: string, t: Translate): { color: ColorValue; label: string } {
  if (state === 'buffering') {
    return { color: 'accent', label: t('admin.buffering') };
  }
  if (state === 'playing') {
    return { color: 'success', label: t('admin.playing') };
  }
  return { color: 'text/50', label: t('admin.paused') };
}

function subtitleOf(s: PlaybackSession, t: Translate): string {
  if (s.kind === 'episode' && s.season != null) {
    return t('admin.episodeShort', { season: s.season, episode: s.episode ?? '' });
  }
  return s.year == null ? '' : String(s.year);
}

function StopButton({ onStop }: Readonly<{ onStop: (() => void) | null }>) {
  const t = useT();
  if (!onStop) {
    return null;
  }
  return (
    <IconButton control="sm" label={t('admin.stopStream')} onPress={onStop}>
      <Icon name="player-stop-filled" size={15} color="danger" />
    </IconButton>
  );
}

const card = styles({
  root: { border: 'border', gap: 18, px: 20, py: 18, '@md': { row: true } },
  head: { between: true, align: 'stretch', gap: 18, '@lg': { row: true, align: 'flex-start' } },
  title: { gap: 10, '@md': { row: true } },
  viewer: { shrink: 0, gap: 11, justify: 'flex-end', maxW: '100%', '@lg': { maxW: '45%' } },
});

export function NowPlayingCard({
  s,
  avatarUrl,
  onStop,
}: Readonly<{ s: PlaybackSession; avatarUrl?: string | null; onStop: (() => void) | null }>) {
  const { apiBase } = useAdminHost();
  const t = useT();
  const { color: stateColor, label: stateLabel } = transportTone(s.state, t);
  const sub = subtitleOf(s, t);

  return (
    <Surface elevated pad="none" style={card.root}>
      <NowPlayingThumb s={s} />

      <Box flex minW={0} gap={12}>
        <Box style={card.head}>
          <Box flex minW={0}>
            <Box style={card.title}>
              <Text variant="h2" accessibilityRole="header" lines={1} shrink={1} minW={0}>
                {s.showTitle ?? s.title}
              </Text>
              <Row gap={6} shrink={0}>
                <PillDot tone={stateColor} pulse={s.state !== 'paused'} />
                <Text variant="meta" color={stateColor}>
                  {stateLabel}
                </Text>
              </Row>
            </Box>
            <Text variant="meta" color="textDim" mt={4}>
              {[sub, s.videoLabel].filter((part) => part && part !== '-').join(' · ')}
            </Text>
          </Box>
          <Row style={card.viewer}>
            <Box align="flex-end" shrink={1} minW={0}>
              <Text variant="label" lines={1}>
                {s.username}
              </Text>
              <Text variant="meta" color="textDim" lines={1}>
                {s.player} · {s.device}
              </Text>
            </Box>
            <Avatar
              name={s.username}
              src={resolveImageUrl(apiBase, avatarUrl)}
              size={38}
              roundness={10 / 38}
            />
            <StopButton onStop={onStop} />
          </Row>
        </Box>

        <SessionProgress s={s} />
        <Divider />
        <SessionStats s={s} />
      </Box>
    </Surface>
  );
}

// Open with `await StopStreamModal.call({ session })`; resolves `true` once the
// session was terminated, `false` if dismissed. Mounted once by `ConsoleModalHosts`.
export const StopStreamModal = createCallable<{ session: PlaybackSession }, boolean>(
  ({ call, session }) => {
    const t = useT();
    const { client } = useAdminHost();
    const [message, setMessage] = useState('');
    const [busy, setBusy] = useState(false);

    async function stop() {
      setBusy(true);
      try {
        await client.admin.terminateSession(session.id, message);
        call.end(true);
      } finally {
        setBusy(false);
      }
    }

    return (
      <Dialog.Root
        open
        title={t('admin.stopStreamTitle')}
        width="md"
        onClose={() => call.end(false)}
      >
        <Text variant="meta" color="textDim">
          {t('admin.stopStreamDesc', { user: session.username })}
        </Text>
        <Field.Root label={t('admin.stopMessageLabel')}>
          <Field.Textarea
            rows={2}
            value={message}
            onValueChange={setMessage}
            placeholder={t('admin.stopMessagePlaceholder')}
          />
        </Field.Root>
        <Dialog.Actions
          onCancel={() => call.end(false)}
          cancelLabel={t('common.cancel')}
          onConfirm={() => void stop()}
          confirmLabel={t('admin.stopStream')}
          destructive
          busy={busy}
        />
      </Dialog.Root>
    );
  },
);
