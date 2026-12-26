import type { MediaItem } from '@kromatv/client/media';
import { useState } from 'react';
import { QueueBoard } from './queue-board';

/** One {@link QueueBoard} for the provider's lifetime, and what it shows. */
export function useQueueBoard() {
  const [active, setActive] = useState<Record<string, number>>({});
  const [pausedIds, setPausedIds] = useState<string[]>([]);
  const [queuedIds, setQueuedIds] = useState<string[]>([]);
  const [activeItems, setActiveItems] = useState<Map<string, MediaItem>>(new Map());
  const [board] = useState(
    () =>
      new QueueBoard({
        items: setActiveItems,
        paused: setPausedIds,
        progress: setActive,
        queued: setQueuedIds,
      }),
  );
  return { board, pace: board.pace, active, pausedIds, queuedIds, activeItems };
}
