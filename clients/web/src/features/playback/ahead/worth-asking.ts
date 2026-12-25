import type { MediaItem } from '@kromatv/client/media';
import { averageBitrateBps, type EngineDecision } from '@kromatv/core';

// Four seconds of anything heavier is a download nobody asked for.
const MOST_BPS = 25_000_000;

/** Whether a few seconds of `item` may be asked for before anyone wants them. */
export const isWorthAsking = (item: MediaItem, { kind }: EngineDecision): boolean =>
  kind !== 'direct' && (averageBitrateBps(item) ?? 0) <= MOST_BPS;
