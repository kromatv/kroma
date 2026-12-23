import { stopNativePlayer } from '#mobile/player/engine/shutdown';
import { patchPlayer } from '#mobile/player/engine/types';
import { type ClipRig, failClip, patchClip } from './clip-rig';

export function openClip(rig: ClipRig, uri: string, title: string): void {
  const { player, core } = rig;
  void player
    .replaceAsync({ uri, metadata: { title } })
    .catch(() => failClip(rig))
    .finally(() => {
      if (!core.active) {
        stopNativePlayer(player);
      }
    });
}

/** Goes to `sec`, kept inside a file whose length is known. */
export function seekClip({ player, core, show }: ClipRig, sec: number): void {
  if (!core.active) {
    return;
  }
  const end = player.duration;
  const at = Math.max(0, end > 0 ? Math.min(sec, end - 1) : sec);
  patchPlayer(player, { currentTime: at });
  patchClip(core, { at });
  show({ cur: at });
}
