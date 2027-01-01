import { resolveMasterStart } from '@kromatv/core';
import type { VideoPlayer } from 'expo-video';
import { failTerminal } from './failure';
import { takeReady } from '../ahead/got-ready';
import { stopNativePlayer } from './shutdown';
import { nativeSource, sourceUrl } from './source';
import {
  clockOf,
  type EngineCore,
  type EngineRig,
  isCurrent,
  isLive,
  nextLoadId,
  patchCore,
  patchPlayer,
  positionOf,
} from './types';

// Read before `started` is cleared for the new source. A player out of buffer
// says it is loading, not that it is playing.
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

function knownStart({ mode, wasReady }: EngineCore, absSec: number): number | null {
  if (mode === 'direct') {
    return 0;
  }
  return wasReady ? absSec : null;
}

function chooseSource(rig: EngineRig, absSec: number): string {
  const { core } = rig;
  const uri = sourceUrl(rig, absSec);
  patchCore(core, { sourceUri: uri, wasReady: core.mode === 'master' && takeReady(uri) });
  return uri;
}

async function settleStart({ core, show }: EngineRig, absSec: number, id: number): Promise<void> {
  if (!core.wasReady) {
    return;
  }
  const baseSec = await resolveMasterStart(core.sourceUri, absSec);
  if (isCurrent(core, id)) {
    patchCore(core, { baseSec });
    show(clockOf(core));
  }
}

function askForPlace({ player, core }: EngineRig): void {
  if (core.pendingSeek !== null) {
    patchPlayer(player, { currentTime: core.pendingSeek });
  }
}

function headFor({ core, show }: EngineRig, absSec: number): void {
  patchCore(core, { openingAt: absSec, settlesBy: 0 });
  show({ waiting: true, ready: false, failed: false, failure: null, cur: absSec });
}

/** Opens the title at `absSec` in the mode the core holds. A master starts at
 * its real keyframe, resolved first, so the absolute clock stays honest. One the
 * server got ready opens while its start is resolved, which is known before its
 * first picture. */
export async function load(rig: EngineRig, absSec: number): Promise<void> {
  const { player, core, show } = rig;
  if (!isLive(core)) {
    return;
  }
  const id = nextLoadId(core);
  const resume = resumeOnLoad(core, player);
  headFor(rig, absSec);
  const { mode } = core;
  const direct = mode === 'direct';
  const uri = chooseSource(rig, absSec);
  const baseSec = knownStart(core, absSec) ?? (await resolveMasterStart(uri, absSec));
  if (!isCurrent(core, id)) {
    return;
  }
  patchCore(core, {
    baseSec,
    pendingSeek: direct && absSec > 0 ? absSec : null,
    openingAt: null,
    elSec: 0,
    bufSec: 0,
    started: false,
    resumeOnLoad: resume,
  });
  const at = baseSec + (core.pendingSeek ?? 0);
  show({ mode, cur: at, buffered: at });
  void settleStart(rig, absSec, id);
  await attach(rig, uri, id);
  askForPlace(rig);
}

/** Opens the title again where it stands, for a change only a new source brings. */
export function reload(rig: EngineRig): void {
  void load(rig, positionOf(rig.core));
}
