import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { useCallback, useRef } from 'react';
import { prepareAhead, type TransferOrder } from './transfer-order';

/** Asks the server, once per title, to make the title at the head of `queue`
 * while the one before it downloads. */
export function usePrepareAhead(
  client: KromaClient | null,
  orderFor: (item: MediaItem) => TransferOrder,
): (queue: string[], items: Map<string, MediaItem>) => void {
  const asked = useRef<Set<string>>(new Set());
  return useCallback(
    (queue: string[], items: Map<string, MediaItem>) => {
      const next = items.get(queue[0] ?? '');
      if (!client || !next || asked.current.has(next.id)) {
        return;
      }
      asked.current.add(next.id);
      prepareAhead(client, orderFor(next));
    },
    [client, orderFor],
  );
}
