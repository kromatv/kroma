import type { AudioTrack, StatusChangeEventPayload, TimeUpdateEventPayload } from 'expo-video';
import { fallBack } from './fallback';
import { listenToPlayback, removeAll, whileLive } from './listeners';
import { isAtEnd, playedOn, STARTED_AFTER_SEC } from './native-clock';
import { type EngineRig, isLive, nativeTrackKey, patchCore, patchPlayer } from './types';

function applyPendingSeek({ player, core }: EngineRig): void {
  if (core.pendingSeek !== null) {
    patchPlayer(player, { currentTime: core.pendingSeek });
    patchCore(core, { elSec: core.pendingSeek, pendingSeek: null });
  }
}

function resume({ player, core }: EngineRig): void {
  if (core.resumeOnLoad) {
    patchCore(core, { resumeOnLoad: false });
    player.play();
  }
}

// iOS often has a download's tracks ready here without ever firing the event
// that says they changed.
function onReady(rig: EngineRig): void {
  const { player, core, localUri, show } = rig;
  show({ ready: true, waiting: false, failed: false, failure: null });
  if (localUri) {
    show({ localAudio: player.availableAudioTracks });
  }
  applyPendingSeek(rig);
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

function onTime(
  { player, core, show }: EngineRig,
  { currentTime, bufferedPosition }: TimeUpdateEventPayload,
): void {
  if (playedOn(player, core.elSec, currentTime)) {
    show({ waiting: false });
  }
  patchCore(core, {
    started: core.started || currentTime > STARTED_AFTER_SEC,
    elSec: currentTime,
    bufSec: Math.max(0, bufferedPosition),
  });
  show({
    cur: core.baseSec + currentTime,
    buffered: core.baseSec + Math.max(currentTime, core.bufSec),
  });
}

function onEnd({ player, core, show }: EngineRig): void {
  if (core.started && isAtEnd(player)) {
    patchCore(core, { endedNonce: core.endedNonce + 1 });
    show({ endedNonce: core.endedNonce });
  }
}

// Keeps the chosen ordinal honest whichever side switched: the app, the lock
// screen, or the platform's default pick.
function onTrack({ player, core, show }: EngineRig, chosen: AudioTrack): void {
  const audioIndex = player.availableAudioTracks.findIndex(
    (track) => nativeTrackKey(track) === nativeTrackKey(chosen),
  );
  if (audioIndex >= 0) {
    patchCore(core, { audioIndex });
    show({ audioIndex });
  }
}

// A stream ignores its native tracks: the server chooses what it plays.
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
