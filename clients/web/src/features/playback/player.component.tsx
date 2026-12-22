import {
  RoomBanner,
  RoomCamera,
  RoomMic,
  RoomPill,
  RoomReactionFloat,
  RoomReactions,
  RoomStage,
  RoomStartButton,
  RoomTiles,
  useRoomCall,
} from '@kromatv/app';
import { useFilmDuck, useRoomController, useRoomNext } from '@kromatv/core/react';
import { ItemId, type MediaItem } from '@kromatv/client/media';
import type { Room } from '@kromatv/client/together';
import { audioSupport, playerSubtitle } from '@kromatv/core';
import {
  Player as UnifiedPlayer,
  useCast,
  useChapters,
  useSubtitleAppearance,
  useT,
  useUpNext,
  WEB_FLAGS,
} from '@kromatv/ui';
import { Box, Button, backdropBlur, classes, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useCallback, useMemo, useState } from 'react';
import { airPlayElsewhere } from '#web/features/playback/airplay-elsewhere';
import { castOffer } from '#web/features/playback/cast/cast-offer';
import { useAirPlay } from '#web/features/playback/use-airplay.hook';
import { usePlaybackSession } from '#web/features/playback/use-playback-session.hook';
import { useResumeProgress } from '#web/features/playback/use-resume-progress.hook';
import { heldStartIn, useWebRoomSession } from '#web/features/playback/use-web-room-session.hook';
import { useWebController } from '#web/features/playback/use-web-controller.hook';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useStoryboard } from '#web/shared/lib/playback/use-storyboard.hook';
import { useViewerId } from '#web/shared/lib/providers/auth';
import { useKidsSession } from '#web/shared/lib/providers/use-kids-session.hook';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { useCastFromPlayer } from '#web/shared/ui/cast/cast-from-player.hook';

const PREVIEW_W = 176;

const sDefinition = styles({ frost: backdropBlur(4), inheritCorner: { borderRadius: 'inherit' } });

function soloResume(at: number | null, room: Room | null): number | null {
  return room ? null : at;
}

/** Adapts the web engine to the shared unified `<Player>`; layers on web-only
 *  concerns (admin-stop overlay, session heartbeat). */
export function Player({
  item,
  next,
  following,
  onPlayItem,
  onFollowRoom,
  onGoHome,
  onClose,
  room,
}: Readonly<{
  item: MovieView;
  next?: MediaItem | null;
  following?: MediaItem[];
  onPlayItem: (id: ItemId) => void;
  onFollowRoom: (room: Room) => void;
  onGoHome?: () => void;
  onClose: () => void;
  room: Room | null;
}>) {
  const webRuntime = useWebRuntime();

  const s = useStyles(sDefinition);

  const t = useT();
  const cast = useCast();
  const [held] = useState(() => heldStartIn(room));
  const [filmGain, setFilmGain] = useState(1);
  const wc = useWebController(item, held, filmGain);
  const { videoRef, pb, subtitleGen } = wc;
  const viewer = useViewerId();
  const session = useWebRoomSession({ room, viewer, pb, pip: wc.controller.pipActive });
  const call = useRoomCall(session, viewer);
  useFilmDuck(call, viewer, setFilmGain);
  const goOn = useRoomNext(session, {
    itemId: item.id,
    next,
    alone: onPlayItem,
    follow: onFollowRoom,
  });
  const kids = useKidsSession();
  const controller = useRoomController(wc.controller, session, pb.getPosition);
  const { getPosition } = pb;
  const together = useMemo(
    () => ({ item, at: () => getPosition() * 1000, onStarted: onFollowRoom }),
    [item, getPosition, onFollowRoom],
  );
  const [appearance, setAppearance] = useSubtitleAppearance();
  const storyboard = useStoryboard(item.id);
  const tileAt = useCallback((sec: number) => storyboard.tile(sec, PREVIEW_W), [storyboard]);
  const upNext = useUpNext(webRuntime.client, t, item, following);
  const chapters = useChapters(webRuntime.client, item.id);
  const surfaceKey = `${pb.anchor}:${pb.audioIndex}`;
  const airplay = useAirPlay(videoRef, { key: surfaceKey, native: pb.nativeSource });
  const offer = castOffer(cast, airplay);
  const flags = useMemo(() => ({ ...WEB_FLAGS, cast: offer.cast }), [offer.cast]);
  const castHere = useCastFromPlayer(item.id, {
    session,
    positionMs: () => Math.round(pb.getPosition() * 1000),
    onClose,
    airPlay: offer.airPlay,
  });
  const art =
    webRuntime.client.media.artwork.backdropFor(item) ??
    webRuntime.client.media.artwork.posterFor(item);

  const position = useMemo(() => ({ getPosition: pb.getPosition }), [pb.getPosition]);
  const resumeAt = soloResume(useResumeProgress(videoRef, item, position), room);
  const [terminated, setTerminated] = useState<string | null>(null);

  usePlaybackSession({
    item,
    getPosition: pb.getPosition,
    videoRef,
    baseSec: pb.baseSec,
    playing: pb.playing,
    waiting: pb.waiting,
    mode: wc.playbackMode,
    audioLabel: wc.audioLabel,
    subtitleLabel: wc.subtitleLabel,
    onTerminated: (message) => {
      try {
        videoRef.current?.pause();
      } catch {
        /* ignore */
      }
      setTerminated(message?.trim() || t('player.stoppedDefault'));
    },
  });

  const audio = audioSupport(item);
  const warn =
    !audio.canPlay && wc.playbackMode === 'direct' && audio.messageKey
      ? t(audio.messageKey, audio.messageVars)
      : null;

  const intro = useMemo(() => (item.markers ?? []).find((m) => m.kind === 'intro'), [item.markers]);
  const introActive =
    intro != null && pb.cur * 1000 >= intro.startMs && pb.cur * 1000 < intro.endMs;

  const nextTitle = next
    ? {
        title: next.episodeTitle ?? next.title,
        subtitle:
          next.season != null && next.episode != null
            ? `S${next.season} E${next.episode}`
            : undefined,
        posterUrl:
          webRuntime.client.media.artwork.backdropFor(next) ??
          webRuntime.client.media.artwork.posterFor(next),
      }
    : null;

  const surface = (
    <video
      key={surfaceKey}
      ref={videoRef}
      playsInline
      crossOrigin="anonymous"
      className={classes(s.inheritCorner)}
    >
      {/* Empty track satisfies the captions requirement; SubtitleRenderer renders cues out-of-band. */}
      <track kind="captions" />
    </video>
  );

  const player = (
    <UnifiedPlayer.Root
      controller={controller}
      flags={flags}
      title={item.title}
      onCast={castHere}
      onClose={onClose}
    >
      <UnifiedPlayer.Title>{item.title}</UnifiedPlayer.Title>
      <UnifiedPlayer.Subtitle>{playerSubtitle(t, item)}</UnifiedPlayer.Subtitle>
      {warn ? <UnifiedPlayer.Warning>{warn}</UnifiedPlayer.Warning> : null}
      <UnifiedPlayer.Actions>
        <RoomMic headphones />
        <RoomCamera />
        <RoomReactions session={session} />
        <RoomPill session={session} kids={kids} />
        <RoomStartButton />
      </UnifiedPlayer.Actions>
      <UnifiedPlayer.Transport chapters={chapters} tileAt={tileAt} />
      <UnifiedPlayer.Subtitles
        appearance={appearance}
        onAppearanceChange={setAppearance}
        gen={subtitleGen}
      />
      <UnifiedPlayer.UpNext data={upNext.data} onPlay={(i) => goOn.playItem(ItemId.parse(i.id))} />
      <UnifiedPlayer.Credits
        markers={item.markers ?? undefined}
        next={nextTitle}
        onPlay={goOn.playNext}
        onCancel={goOn.notNow}
        cancelOn={goOn.calledOff}
      />
      <UnifiedPlayer.PostPlay item={upNext.postPlay} onHome={onGoHome} />
      {intro ? (
        <UnifiedPlayer.SkipIntro
          active={introActive}
          onSkip={() => controller.seekTo(intro.endMs / 1000)}
        />
      ) : null}
      {resumeAt != null ? <UnifiedPlayer.Resume at={resumeAt} art={art} /> : null}
      <UnifiedPlayer.Media>{surface}</UnifiedPlayer.Media>
      {airPlayElsewhere(airplay, art)}
      <RoomTiles session={session} viewer={viewer} />
      <RoomBanner session={session} viewer={viewer} kids={kids} />
      <RoomReactionFloat session={session} viewer={viewer} />
      {terminated ? (
        <UnifiedPlayer.Panel>
          <Box fill z={80} center gap={20} px={32} bg="black/85" style={s.frost}>
            <Icon name="player-stop-filled" size={52} color="danger" />
            <Text variant="body" color="white/80" maxW={460} textAlign="center">
              {terminated}
            </Text>
            <Button
              variant="primary"
              size="sm"
              icon="chevron-left"
              label={t('player.back')}
              onPress={onClose}
            />
          </Box>
        </UnifiedPlayer.Panel>
      ) : null}
    </UnifiedPlayer.Root>
  );
  return (
    <RoomStage
      session={session}
      call={call}
      offer={together}
      viewer={viewer}
      kids={kids}
      title={item.title}
    >
      {player}
    </RoomStage>
  );
}
