import type { AudioTrack, StatusChangeEventPayload, TimeUpdateEventPayload } from 'expo-video';
import { fallBack } from './fallback';
import { listenToPlayback, removeAll, whileLive } from './listeners';
import { isAtEnd, playedOn, SEEK_JUMP_SEC, STARTED_AFTER_SEC } from './native-clock';
import {
  clockOf,
  type EngineCore,
  type EngineRig,
  isLive,
  nativeTrackKey,
  patchCore,
  patchPlayer,
} from './types';

function settlePendingSeek({ player, core }: EngineRig): void {
  if (core.pendingSeek === null) {
    return;
  }
  if (player.currentTime < STARTED_AFTER_SEC) {
    patchPlayer(player, { currentTime: core.pendingSeek });
  }
  patchCore(core, { elSec: core.pendingSeek, pendingSeek: null });
}

function resume({ player, core }: EngineRig): void {
  if (core.resumeOnLoad) {
    patchCore(core, { resumeOnLoad: false });
    player.play();
  }
}

// iOS often has a download's tracks ready here without the event that says so.
function onReady(rig: EngineRig): void {
  const { player, core, localUri, show } = rig;
  show({ ready: true, waiting: false, failed: false, failure: null });
  if (localUri) {
    show({ localAudio: player.availableAudioTracks });
  }
  settlePendingSeek(rig);
  if (core.mode === 'direct' && player.duration > 0) {
    show({ dur: player.duration });
  }
  resume(rig);
}

function onStatus(rig: EngineRig, { status, error }: StatusChangeEventPayload): void {
  if (status === 'error') {
    fallBack(rig, error);
  } else if (status === 'loading') {
    rig.show({ waiting: true });
  } else if (status === 'readyToPlay') {
    onReady(rig);
  }
}

// An iPhone goes on telling the place it left until its seek is done.
function isPlaceBefore({ openingAt, settlesBy, elSec }: EngineCore, currentTime: number): boolean {
  const isElsewhere = Math.abs(currentTime - elSec) > SEEK_JUMP_SEC;
  return openingAt !== null || (isElsewhere && Date.now() < settlesBy);
}

function onTime(
  { player, core, show }: EngineRig,
  { currentTime, bufferedPosition }: TimeUpdateEventPayload,
): void {
  if (isPlaceBefore(core, currentTime)) {
    return;
  }
  if (playedOn(player, core.elSec, currentTime)) {
    show({ waiting: false });
  }
  patchCore(core, {
    started: core.started || currentTime > STARTED_AFTER_SEC,
    elSec: currentTime,
    bufSec: Math.max(0, bufferedPosition),
  });
  show(clockOf(core));
}

function onEnd({ player, core, show }: EngineRig): void {
  if (core.started && isAtEnd(player)) {
    patchCore(core, { endedNonce: core.endedNonce + 1 });
    show({ endedNonce: core.endedNonce });
  }
}

// The lock screen and the platform's default pick switch tracks too.
function onTrack({ player, core, show }: EngineRig, chosen: AudioTrack): void {
  const audioIndex = player.availableAudioTracks.findIndex(
    (track) => nativeTrackKey(track) === nativeTrackKey(chosen),
  );
  if (audioIndex >= 0) {
    patchCore(core, { audioIndex });
    show({ audioIndex });
  }
}

function trackListeners(rig: EngineRig) {
  const { player, core, localUri, show } = rig;
  const downloaded = () => isLive(core) && Boolean(localUri);
  return [
    player.addListener(
      'availableAudioTracksChange',
      whileLive(downloaded, ({ availableAudioTracks }) =>
        show({ localAudio: availableAudioTracks }),
      ),
    ),
    player.addListener(
      'audioTrackChange',
      whileLive(downloaded, ({ audioTrack }) => {
        if (audioTrack) {
          onTrack(rig, audioTrack);
        }
      }),
    ),
  ];
}

/** Follows the native player until the returned function is called. */
export function listen(rig: EngineRig): () => void {
  const { player, core, show } = rig;
  const subscriptions = [
    ...listenToPlayback(player, () => isLive(core), {
      status: (event) => onStatus(rig, event),
      time: (event) => onTime(rig, event),
      playing: ({ isPlaying }) => show({ playing: isPlaying }),
      end: () => onEnd(rig),
    }),
    ...trackListeners(rig),
  ];
  return () => removeAll(subscriptions);
}
