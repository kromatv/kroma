import type { CastAnnounceBody } from '@kromatv/client/cast';
import type { MediaItem } from '@kromatv/client/media';
import type { RoomId } from '@kromatv/client/together';
import { audioTrackLabel, langName } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { PlayerController } from '@kromatv/ui';

export type CastPlaybackReport = NonNullable<CastAnnounceBody['playback']>;

/** The room a player plays in, and how everyone there goes on to the next
 * title, undefined without one. */
interface CastRoom {
  id: RoomId;
  playNext: (() => void) | undefined;
}

/** The running player, with the room it plays in. */
export interface CastTarget {
  item: MediaItem;
  controller: PlayerController;
  room?: CastRoom | null;
}

// `buffering` is "playing, stalled": the sender keeps the pause button and
// adds a spinner.
function transportState(controller: PlayerController): 'buffering' | 'playing' | 'paused' {
  if (controller.waiting) {
    return 'buffering';
  }
  return controller.playing ? 'playing' : 'paused';
}

/** How far ahead the player holds, in ms, or `undefined` for a player with no buffered range to report. */
export function bufferedMsOf(bufEnd: number | null): number | undefined {
  return bufEnd === null ? undefined : Math.round(bufEnd * 1000);
}

/** Whether a report says the picture is moving. */
export function isPlaying(report: CastPlaybackReport | null): boolean {
  return report?.state === 'playing';
}

/** What a sender has to hear about at once when it moves, as one string. */
export function signatureOf(target: CastTarget | null): string {
  if (!target) {
    return '';
  }
  const { item, controller, room } = target;
  return [
    item.id,
    room?.id ?? 'alone',
    transportState(controller),
    controller.audioIndex,
    controller.subtitleIndex ?? 'off',
    controller.audioTracks.length,
    controller.subtitles.length,
  ].join('|');
}

function audioRows({ audioTracks }: PlayerController, t: Translate) {
  return audioTracks.map((track, i) => ({
    index: track.index,
    label: audioTrackLabel(t, track) ?? `#${i + 1}`,
  }));
}

// Picture subs (PGS/VobSub) are not selectable on a TV, so a remote must not
// offer a track this player would refuse to switch to.
function subtitleRows({ subtitles }: PlayerController, t: Translate) {
  return subtitles
    .filter((s) => s.selectable)
    .map((s) => ({
      index: s.index,
      label: (s.ai && s.label ? s.label : langName(t, s.language)) || t('player.langUnknown'),
    }));
}

/** What the receiver reports about the running player. The track lists are the
 * player's own, so a phone offers what this TV can actually switch to. */
export function reportOf({ item, controller, room }: CastTarget, t: Translate): CastPlaybackReport {
  return {
    itemId: item.id,
    positionMs: Math.max(0, Math.round(controller.cur * 1000)),
    durationMs: controller.dur > 0 ? Math.round(controller.dur * 1000) : null,
    bufferedMs: bufferedMsOf(controller.bufEnd),
    state: transportState(controller),
    audioTracks: audioRows(controller, t),
    audioIndex: controller.audioIndex,
    subtitles: subtitleRows(controller, t),
    subtitleIndex: controller.subtitleIndex ?? undefined,
    roomId: room?.id,
  };
}
