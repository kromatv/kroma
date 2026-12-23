import type { VideoPlayer } from 'expo-video';
import { load, reload } from './load';
import {
  type AudioFilterMode,
  type EngineCore,
  type EngineRig,
  isLive,
  NATIVE_SEEK_AHEAD,
  patchCore,
  patchPlayer,
  positionOf,
} from './types';

/** The absolute place, read from the native clock between two time updates, or
 * from the last update once the player is released. */
export function nativePositionSec(core: EngineCore, player: VideoPlayer): number {
  try {
    return core.baseSec + player.currentTime;
  } catch {
    return positionOf(core);
  }
}

// A file seeks natively anywhere; a master only from its anchor to a little past
// the playhead, further than which the server may not have written it yet.
function seeksNatively(core: EngineCore, absSec: number): boolean {
  return (
    core.mode === 'direct' ||
    (absSec >= core.baseSec && absSec <= positionOf(core) + NATIVE_SEEK_AHEAD)
  );
}

/** Goes to `absSec`, kept inside a title of `durSec` seconds (0 when unknown). */
export function seekTo(rig: EngineRig, durSec: number, absSec: number): void {
  const { player, core, show } = rig;
  if (!isLive(core)) {
    return;
  }
  const target = Math.max(0, Math.min(absSec, durSec > 0 ? durSec - 1 : absSec));
  if (!seeksNatively(core, target)) {
    void load(rig, target);
    return;
  }
  const elSec = core.mode === 'direct' ? target : target - core.baseSec;
  patchPlayer(player, { currentTime: elSec });
  patchCore(core, { elSec });
  show({ cur: target });
}

// A download carries every track, so the native player switches in place.
function setNativeAudio({ player, core, show }: EngineRig, audioIndex: number): void {
  const audioTrack = player.availableAudioTracks[audioIndex];
  if (audioTrack) {
    patchPlayer(player, { audioTrack });
    patchCore(core, { audioIndex });
    show({ audioIndex });
  }
}

/** Plays another audio track. A stream takes it from the server's master, where
 * playback stands. */
export function setAudio(rig: EngineRig, audioIndex: number): void {
  const { core, localUri, show } = rig;
  if (!isLive(core)) {
    return;
  }
  if (localUri) {
    setNativeAudio(rig, audioIndex);
    return;
  }
  if (audioIndex === core.audioIndex && core.mode === 'master') {
    return;
  }
  patchCore(core, { audioIndex, mode: 'master' });
  show({ audioIndex });
  reload(rig);
}

function returnsToFile(core: EngineCore): boolean {
  return core.filter === 'off' && !core.fellBack && core.audioIndex === 0 && !core.subtitle;
}

/** Applies a volume filter. It is the server's work, so any filter forces the
 * master, and turning it off returns to a `directPlayable` file. */
export function setFilter(rig: EngineRig, filter: AudioFilterMode, directPlayable: boolean): void {
  const { core, localUri, show } = rig;
  if (!isLive(core) || localUri || filter === core.filter) {
    return;
  }
  patchCore(core, { filter });
  show({ filter });
  patchCore(core, { mode: directPlayable && returnsToFile(core) ? 'direct' : 'master' });
  reload(rig);
}

/** Burns `subtitle` into a stream, or takes it off. */
export function setSubtitle(rig: EngineRig, subtitle: string | null): void {
  const { core, localUri } = rig;
  if (!isLive(core) || localUri || subtitle === core.subtitle) {
    return;
  }
  patchCore(core, { subtitle, mode: 'master' });
  reload(rig);
}
