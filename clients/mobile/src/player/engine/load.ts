import { resolveMasterStart } from '@kromatv/core';
import type { VideoPlayer } from 'expo-video';
import { failTerminal } from './failure';
import { stopNativePlayer } from './shutdown';
import { nativeSource, sourceUrl } from './source';
import {
  type EngineCore,
  type EngineRig,
  isCurrent,
  isLive,
  nextLoadId,
  patchCore,
  positionOf,
} from './types';

// Must be read before `started` is cleared for the new source. A player out of
// buffer says it is loading, not that it is playing.
function resumeOnLoad(core: EngineCore, player: VideoPlayer): boolean {
  return !core.started || player.playing || player.status === 'loading';
}

async function attach(rig: EngineRig, uri: string, id: number): Promise<void> {
  const { player, core } = rig;
  await player
    .replaceAsync(nativeSource(rig, uri))
    .catch((error: unknown) => {
      failTerminal(rig, { error, uri, id });
    })
    .finally(() => {
      if (!isLive(core)) {
        stopNativePlayer(player);
      }
    });
}

/** Opens the title at `absSec` in the mode the core holds. A master starts at
 * its real keyframe, resolved first, so the absolute clock stays honest. */
export async function load(rig: EngineRig, absSec: number): Promise<void> {
  const { player, core, show } = rig;
  if (!isLive(core)) {
    return;
  }
  const id = nextLoadId(core);
  const resume = resumeOnLoad(core, player);
  show({ waiting: true, ready: false, failed: false, failure: null });
  const { mode } = core;
  const direct = mode === 'direct';
  const uri = sourceUrl(rig, absSec);
  patchCore(core, { sourceUri: uri });
  const baseSec = direct ? 0 : await resolveMasterStart(uri, absSec);
  if (!isCurrent(core, id)) {
    return;
  }
  patchCore(core, {
    baseSec,
    pendingSeek: direct && absSec > 0 ? absSec : null,
    elSec: 0,
    bufSec: 0,
    started: false,
    resumeOnLoad: resume,
  });
  const at = baseSec + (core.pendingSeek ?? 0);
  show({ mode, cur: at, buffered: at });
  await attach(rig, uri, id);
}

/** Opens the title again where it stands, for a change only a new source brings. */
export function reload(rig: EngineRig): void {
  void load(rig, positionOf(rig.core));
}
