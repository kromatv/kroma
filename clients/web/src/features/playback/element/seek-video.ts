import { type EngineDecision, isPlayableAt } from '@kromatv/core';
import type { SeekRoute } from '#web/features/playback/engine/video-engine';

export interface SeekPlace {
  decisionKind: EngineDecision['kind'];
  baseSec: number;
  anchor: number;
  knownDurationMs: number;
  setAnchor: (sec: number) => void;
}

function clampToTitle(absSec: number, knownDurationMs: number): number {
  const last = knownDurationMs > 0 ? knownDurationMs / 1000 - 1 : absSec;
  return Math.max(0, Math.min(last, absSec));
}

/** Moves to an absolute second, a second short of the end at the latest. A
 * target inside what the anchored stream has produced moves the element there
 * is; any other asks for the stream again from there. */
export function seekVideo(v: HTMLVideoElement, absSec: number, place: SeekPlace): SeekRoute {
  const { decisionKind, baseSec, anchor, knownDurationMs, setAnchor } = place;
  const target = clampToTitle(absSec, knownDurationMs);
  if (decisionKind === 'direct') {
    v.currentTime = target;
    return 'inPlace';
  }
  const relative = target - baseSec;
  if (isPlayableAt(v.buffered, relative)) {
    v.currentTime = Math.max(0, relative);
    return 'inPlace';
  }
  setAnchor(target);
  return target === anchor ? 'inPlace' : 'reanchor';
}
