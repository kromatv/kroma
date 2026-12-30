import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { useRef } from 'react';
import type { OrderPlanner } from './smaller/order-planner';
import { prepareAhead } from './transfer-order';

type AskAhead = (queue: string[], items: Map<string, MediaItem>) => Promise<void> | null;

/** Asks the server, once per title, to make the title at the head of `queue`
 * while the one before it downloads, in the version `planner` takes. Answers a
 * promise while that version is being settled. */
export function usePrepareAhead(
  client: KromaClient | null,
  planner: OrderPlanner | null,
): AskAhead {
  const asked = useRef<Set<string>>(new Set());
  const asking = useRef<Promise<void> | null>(null);
  return (queue: string[], items: Map<string, MediaItem>) => {
    const next = items.get(queue[0] ?? '');
    if (!client || !planner || !next || asked.current.has(next.id)) {
      return asking.current;
    }
    asked.current.add(next.id);
    const settled = planner.settled(next);
    if (settled) {
      prepareAhead(client, settled);
      return null;
    }
    asking.current = planner
      .planned(next)
      .then(
        (order) => prepareAhead(client, order),
        () => void asked.current.delete(next.id),
      )
      .finally(() => {
        asking.current = null;
      });
    return asking.current;
  };
}
