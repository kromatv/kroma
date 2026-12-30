import type { MediaItem } from '@kromatv/client/media';
import { failTerminal } from './failure';
import { load } from './load';
import { carriesAac } from './source';
import { type EngineCore, type EngineRig, patchCore, positionOf } from './types';

const isAv1 = (item: MediaItem) => item.video?.codec === 'av1';

/** What to change before trying a title that failed again, or null when nothing
 * is left to try: a master opened on the server's word is asked for first, the
 * file gives way to the server's master, an AV1 copy to a
 * re-encoded picture, and copied audio to AAC. */
export function nextAttempt(core: EngineCore, item: MediaItem): Partial<EngineCore> | null {
  if (core.wasReady) {
    return { wasReady: false };
  }
  if (core.mode === 'direct') {
    return { fellBack: true, mode: 'master', av1Refused: isAv1(item) };
  }
  if (isAv1(item) && !core.av1Refused) {
    return { av1Refused: true };
  }
  return carriesAac(core, item) ? null : { forceAac: true };
}

/** Tries a title that failed another way, at the same place, or gives up once
 * nothing is left. A download has no server to fall back to. */
export function fallBack(rig: EngineRig, error: unknown): void {
  const { core, item, localUri } = rig;
  const next = localUri ? null : nextAttempt(core, item);
  if (next) {
    patchCore(core, next);
    void load(rig, core.pendingSeek ?? positionOf(core));
    return;
  }
  failTerminal(rig, { error, uri: core.sourceUri, id: core.loadId });
}
