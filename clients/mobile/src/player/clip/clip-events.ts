import type { StatusChangeEventPayload, TimeUpdateEventPayload } from 'expo-video';
import { listenToPlayback, removeAll } from '#mobile/player/engine/listeners';
import { isAtEnd, playedOn, STARTED_AFTER_SEC } from '#mobile/player/engine/native-clock';
import { type ClipRig, failClip, patchClip } from './clip-rig';

// The first one plays; a later one finds the viewer's pause and leaves it.
function onReady({ player, core, show }: ClipRig): void {
  show({ waiting: false });
  if (player.duration > 0) {
    show({ dur: player.duration });
  }
  if (!core.autoplayed) {
    patchClip(core, { autoplayed: true });
    player.play();
  }
}

function onStatus(rig: ClipRig, { status }: StatusChangeEventPayload): void {
  if (status === 'error') {
    failClip(rig);
  } else if (status === 'loading') {
    rig.show({ waiting: true });
  } else if (status === 'readyToPlay') {
    onReady(rig);
  }
}

function onTime(
  { player, core, show }: ClipRig,
  { currentTime, bufferedPosition }: TimeUpdateEventPayload,
): void {
  if (playedOn(player, core.at, currentTime)) {
    show({ waiting: false });
  }
  patchClip(core, {
    started: core.started || currentTime > STARTED_AFTER_SEC,
    at: currentTime,
  });
  show({ cur: currentTime, buffered: Math.max(currentTime, bufferedPosition) });
}

function onEnd({ player, core, show }: ClipRig): void {
  if (core.started && isAtEnd(player)) {
    patchClip(core, { endedNonce: core.endedNonce + 1 });
    show({ endedNonce: core.endedNonce });
  }
}

/** Follows the native player until the returned function is called. */
export function listenToClip(rig: ClipRig): () => void {
  const { player, core, show } = rig;
  const subscriptions = listenToPlayback(player, () => core.active, {
    status: (event) => onStatus(rig, event),
    time: (event) => onTime(rig, event),
    playing: ({ isPlaying }) => show({ playing: isPlaying }),
    end: () => onEnd(rig),
  });
  return () => removeAll(subscriptions);
}
