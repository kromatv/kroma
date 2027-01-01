import type { EngineCore, EngineView } from './types';

export interface Opening {
  /** Whether the title opens as the file it is. */
  asFile: boolean;
  startSec: number;
  localUri?: string;
  audioIndex: number;
  subtitle: string | null;
}

// Direct play carries the file's default audio and no burned-in subtitle.
function opensDirect({ asFile, localUri, audioIndex, subtitle }: Opening): boolean {
  return Boolean(localUri) || (asFile && audioIndex === 0 && !subtitle);
}

/** The engine before its first load. */
export function openingCore(opening: Opening): EngineCore {
  const { asFile, startSec, audioIndex, subtitle } = opening;
  return {
    active: true,
    terminal: false,
    sourceUri: '',
    mode: opensDirect(opening) ? 'direct' : 'master',
    wasReady: false,
    baseSec: 0,
    elSec: 0,
    bufSec: 0,
    fellBack: false,
    refusedVideoCodecs: [],
    forceAac: false,
    resumeOnLoad: true,
    pendingSeek: asFile && startSec > 0 ? startSec : null,
    openingAt: null,
    settlesBy: 0,
    audioIndex,
    filter: 'off',
    quality: 'auto',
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
    quality: 'auto',
    localAudio: [],
    rate: 1,
  };
}
