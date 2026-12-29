import { isWholeMaster } from '@kromatv/core';

/** Where a stream's own clock starts on the title's, and how long the title is
 * when the server knows. */
export interface StreamClock {
  baseSec: number;
  durationSec: number | null;
  /** Whether every second from its start on can be sought to. */
  isWhole: boolean;
}

function numberHeader(headers: Pick<Headers, 'get'>, name: string): number {
  const raw = headers.get(name);
  return raw === null ? Number.NaN : Number(raw);
}

/** Reads the clock of a master asked for at `anchor`, which is where it starts
 * when the server does not say. */
export function streamClock(headers: Pick<Headers, 'get'>, anchor: number): StreamClock {
  const start = numberHeader(headers, 'X-Hls-Start');
  const total = numberHeader(headers, 'X-Media-Duration');
  return {
    baseSec: Number.isFinite(start) ? start : anchor,
    durationSec: Number.isFinite(total) && total > 0 ? total : null,
    isWhole: isWholeMaster(headers),
  };
}
