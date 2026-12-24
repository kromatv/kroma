import type { SourceDecision } from '#mobile/player/caps';
import type { EngineCore, EngineView } from './types';

export interface Opening {
  decision: SourceDecision;
  startSec: number;
  localUri?: string;
  audioIndex: number;
  subtitle: string | null;
}

// Direct play always carries the container's default audio and no burned-in
// subtitle, so anything else opens on the server's master.
function opensDirect({ decision, localUri, audioIndex, subtitle }: Opening): boolean {
  return Boolean(localUri) || (decision.direct && audioIndex === 0 && !subtitle);
}

/** The engine before its first load. */
export function openingCore(opening: Opening): EngineCore {
  const { decision, startSec, audioIndex, subtitle } = opening;
  return {
    active: true,
    terminal: false,
    sourceUri: null,
    mode: opensDirect(opening) ? 'direct' : 'master',
    baseSec: 0,
    elSec: 0,
    bufSec: 0,
    fellBack: false,
    av1Refused: false,
    forceAac: decision.aacMaster,
    resumeOnLoad: true,
    pendingSeek: decision.direct && startSec > 0 ? startSec : null,
    audioIndex,
    filter: 'off',
    loadId: 0,
    subtitle,
    started: false,
    endedNonce: 0,
  };
}

/** What shows before the player has said anything. */
export function openingView(core: EngineCore, startSec: number, durationSec: number): EngineView {
  return {
    cur: startSec,
    buffered: startSec,
    dur: durationSec,
    playing: false,
    waiting: true,
    ready: false,
    failed: false,
    failure: null,
    endedNonce: 0,
    mode: core.mode,
    audioIndex: core.audioIndex,
    filter: 'off',
    localAudio: [],
    rate: 1,
  };
}
