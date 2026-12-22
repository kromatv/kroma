import type { KromaClient } from '@kromatv/client';
import { ItemId, type MediaItem } from '@kromatv/client/media';
import type { ReportCategory } from '@kromatv/client/reports';
import { playerSubtitle } from '@kromatv/core';
import {
  Player,
  type PlayerController,
  TV_FLAGS,
  useChapters,
  useSubtitleAppearance,
  useT,
} from '@kromatv/ui';
import { useCallback, useEffect, useMemo } from 'react';
import { useEnv } from '#tv/shared/providers/env';
import { usePlayerSlot } from '#tv/shared/playback/player-dock';
import { useClient } from '#tv/shared/navigation/router';
import { revealNativeSurface } from '#tv/features/playback/player/native-surface';
import { usePlaybackBackend } from '#tv/features/playback/player/playback-backend';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';
import { useNowPlaying } from '#tv/features/playback/player/use-now-playing.hook';
import { useStoryboard } from '#tv/features/playback/player/use-storyboard.hook';
import { PlayerStopped } from '#tv/features/playback/player-stopped.component';
import { PlayerInRoom } from '#tv/features/playback/room/player-in-room.component';
import { RoomFaces } from '#tv/features/playback/room/room-faces.component';
import { RoomReactions } from '#tv/features/playback/room/room-reactions.component';
import { RoomWatchers } from '#tv/features/playback/room/room-watchers.component';
import { useCastInRoom } from '#tv/features/playback/room/use-cast-in-room.hook';
import { useControllerInRoom } from '#tv/features/playback/room/use-controller-in-room.hook';
import { useRoomNotices } from '#tv/features/playback/room/use-room-notices.hook';
import { useDockedPlayer } from '#tv/features/playback/use-docked-player.hook';
import { stillOf, usePlayerNext } from '#tv/features/playback/use-player-next.hook';
import { useTvPip } from '#tv/features/playback/use-tv-pip.hook';

const PREVIEW_W = 256;

// Reveal-on-pointer only with a real desktop mouse: a TV remote emits
// phantom pointermove that would pin the chrome open, so there the D-pad
// drives reveal instead (see env.mousePointer).
function usePlayerFlags(surface: Playback['surface']) {
  const { mousePointer } = useEnv();
  const canPip = usePlaybackBackend().pictureInPicture(surface);
  return useMemo(
    () => ({ ...TV_FLAGS, pointer: mousePointer, pip: canPip }),
    [mousePointer, canPip],
  );
}

function useRevealedPlane({ surface, ready }: Pick<Playback, 'surface' | 'ready'>): void {
  useEffect(() => {
    if (surface === 'video' || !ready) {
      return undefined;
    }
    return revealNativeSurface();
  }, [surface, ready]);
}

function useTileAt(client: KromaClient, item: MediaItem) {
  const storyboard = useStoryboard(client, item.id);
  return useCallback((sec: number) => storyboard.tile(sec, PREVIEW_W), [storyboard]);
}

// Targets exactly what is playing: for a series, the episode, not the show.
function useReport(client: KromaClient, { id, kind }: MediaItem) {
  return useCallback(
    async (category: ReportCategory) => {
      await client.reports.create({
        subjectKind: kind === 'episode' ? 'episode' : 'movie',
        subjectId: id,
        category,
        message: null,
      });
    },
    [client, id, kind],
  );
}

function introAt(item: MediaItem, { cur, seekTo }: PlayerController) {
  const intro = (item.markers ?? []).find(({ kind }) => kind === 'intro');
  if (!intro) {
    return null;
  }
  const at = cur * 1000;
  return {
    active: at >= intro.startMs && at < intro.endMs,
    skip: () => seekTo(intro.endMs / 1000),
  };
}

/**
 * The TV player: a thin wrapper adapting the native-plane engine to the
 * shared unified `<Player>`, with TV feature flags (no volume / fullscreen, and
 * picture-in-picture where the surface has it). This handles the surface plane,
 * "up next" autoplay, the dock behind a picture-in-picture window, the room it
 * plays in when people watch together, and the OS now-playing widget; chrome +
 * D-pad interaction live in the shared component.
 */
export function TvPlayer() {
  const { room } = usePlayerSlot();
  return room ? (
    <PlayerInRoom room={room}>
      <PlayerScreen />
    </PlayerInRoom>
  ) : (
    <PlayerScreen />
  );
}

function PlayerScreen() {
  const slot = usePlayerSlot();
  const { item } = slot;
  const client = useClient();
  const t = useT();
  const { Surface } = usePlaybackBackend();
  const moves = useDockedPlayer(slot);
  const pip = useTvPip(moves.onPipStart, moves.onPipStop);
  const { controller, pb, subtitleGen } = useControllerInRoom(client, item, pip);
  const flags = usePlayerFlags(pb.surface);
  const [appearance, setAppearance] = useSubtitleAppearance();
  const tileAt = useTileAt(client, item);
  const chapters = useChapters(client, item.id);
  const goOn = usePlayerNext(item, moves);
  const onReport = useReport(client, item);
  const subtitle = playerSubtitle(t, item);
  const intro = introAt(item, controller);

  // Publish this player to the cast receiver, so a phone can drive it (and pick
  // up the position a cast "play" asked to start from).
  useCastInRoom({ item, controller, goOn });
  useRevealedPlane(pb);
  useRoomNotices();
  useNowPlaying({
    client,
    item,
    title: item.title,
    subtitle,
    durationSec: pb.dur,
    positionSec: pb.cur,
    playing: pb.playing,
    seekTo: controller.seekTo,
    seek: controller.skip,
    seekNonce: pb.seekNonce,
  });

  return (
    <Player.Root
      controller={controller}
      flags={flags}
      title={item.title}
      active={!slot.docked}
      onClose={moves.leave}
    >
      <Player.Title>{item.title}</Player.Title>
      {subtitle ? <Player.Subtitle>{subtitle}</Player.Subtitle> : null}
      <Player.Actions>
        <RoomWatchers />
      </Player.Actions>
      <Player.Transport chapters={chapters} tileAt={tileAt} />
      <Player.Subtitles
        appearance={appearance}
        onAppearanceChange={setAppearance}
        gen={subtitleGen}
      />
      <Player.Report onReport={onReport} />
      <Player.UpNext
        data={goOn.up.data}
        onPlay={(chosen) => goOn.playItem(ItemId.parse(chosen.id))}
      />
      <Player.Credits
        markers={item.markers ?? undefined}
        next={goOn.card}
        onPlay={goOn.playNext}
        onCancel={goOn.notNow}
        cancelOn={goOn.calledOff}
      />
      <Player.PostPlay item={goOn.up.postPlay} onHome={moves.home} />
      {intro ? <Player.SkipIntro active={intro.active} onSkip={intro.skip} /> : null}
      {pb.resumedAt ? <Player.Resume at={pb.resumedAt} art={stillOf(client, item)} /> : null}
      <Player.Media>
        <Surface pb={pb} title={item.title} pip={pip.binding} />
      </Player.Media>
      <RoomFaces />
      <RoomReactions />
      {pb.terminated != null ? (
        <Player.Panel>
          <PlayerStopped message={pb.terminated} onBack={moves.leave} />
        </Player.Panel>
      ) : null}
    </Player.Root>
  );
}
