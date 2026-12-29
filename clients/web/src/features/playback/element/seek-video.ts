import { type EngineDecision, isPlayableAt } from '@kromatv/core';
import type { SeekRoute } from '#web/features/playback/engine/video-engine';

export interface SeekPlace {
  decisionKind: EngineDecision['kind'];
  baseSec: number;
  isWhole: boolean;
  anchor: number;
  knownDurationMs: number;
  setAnchor: (sec: number) => void;
}

function clampToTitle(absSec: number, knownDurationMs: number): number {
  const last = knownDurationMs > 0 ? knownDurationMs / 1000 - 1 : absSec;
  return Math.max(0, Math.min(last, absSec));
}

/** Whether a stream can play an absolute second as it stands: one it has loaded,
 * or any after its start where the server has the whole film. */
export function isWithinStream(
  buffered: TimeRanges,
  { baseSec, isWhole }: Pick<SeekPlace, 'baseSec' | 'isWhole'>,
  absSec: number,
): boolean {
  const relative = absSec - baseSec;
  return (isWhole && relative >= 0) || isPlayableAt(buffered, relative);
}

/** Moves to an absolute second, a second short of the end at the latest. A
 * target the anchored stream can play moves the element there is; any other asks
 * for the stream again from there. */
export function seekVideo(v: HTMLVideoElement, absSec: number, place: SeekPlace): SeekRoute {
  const { decisionKind, baseSec, anchor, knownDurationMs, setAnchor } = place;
  const target = clampToTitle(absSec, knownDurationMs);
  if (decisionKind === 'direct') {
    v.currentTime = target;
    return 'inPlace';
  }
  if (isWithinStream(v.buffered, place, target)) {
    v.currentTime = Math.max(0, target - baseSec);
    return 'inPlace';
  }
  setAnchor(target);
  return target === anchor ? 'inPlace' : 'reanchor';
}
