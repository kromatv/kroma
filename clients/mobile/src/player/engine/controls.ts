import type { VideoPlayer } from 'expo-video';
import { load, reload } from './load';
import {
  type EngineCore,
  type EngineRig,
  isLive,
  NATIVE_SEEK_AHEAD,
  patchCore,
  patchPlayer,
  positionOf,
  SETTLES_MS,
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

// A master seeks from its anchor to a little past the playhead: the server may not have written
// more. One that is about to give way to another has nothing left to seek in.
function seeksNatively(core: EngineCore, absSec: number): boolean {
  if (core.mode === 'direct') {
    return true;
  }
  const isHeld = absSec >= core.baseSec && absSec <= positionOf(core) + NATIVE_SEEK_AHEAD;
  return core.openingAt === null && isHeld;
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
  patchCore(core, { elSec, settlesBy: Date.now() + SETTLES_MS });
  show({ cur: target });
}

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

const asOnFile = ({ filter, quality, audioIndex, subtitle }: EngineCore): boolean =>
  filter === 'off' && quality === 'auto' && audioIndex === 0 && !subtitle;

type Served = Pick<EngineCore, 'filter' | 'quality'>;

/** Applies a volume filter, or plays the title in another quality, where
 * playback stands. Both are the server's work, so either forces the master, and
 * taking them off returns to a `directPlayable` file. */
export function setServed(rig: EngineRig, change: Partial<Served>, directPlayable: boolean): void {
  const { core, localUri, show } = rig;
  const { filter, quality } = { ...core, ...change };
  const isNew = filter !== core.filter || quality !== core.quality;
  if (!isLive(core) || localUri || !isNew) {
    return;
  }
  patchCore(core, change);
  show(change);
  const returns = directPlayable && !core.fellBack && asOnFile(core);
  patchCore(core, { mode: returns ? 'direct' : 'master' });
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
