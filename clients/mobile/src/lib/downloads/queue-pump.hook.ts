import type { KromaClient } from '@kromatv/client';
import { type RefObject, useCallback, useEffect, useMemo, useRef } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useDownloadOrder } from './download-order.hook';
import type { EntryIndex } from './entries.hook';
import { usePrepareAhead } from './prepare-ahead.hook';
import type { usePreparingIds } from './preparing.hook';
import type { QueueBoard } from './queue-board';
import { fillSlots, type QueueRig } from './queue-transfer';
import { useRetry } from './retry.hook';
import { runTransfer } from './transfer';
import { useWakeKeeper } from './wake-keeper.hook';

type PumpParts = { board: QueueBoard } & Pick<EntryIndex, 'upsertEntry'> &
  Pick<ReturnType<typeof usePreparingIds>, 'preparing' | 'prepared'>;

type Pump = () => void;

// A transfer that ends, a timer and the network outlive the session they started
// in, and have to pump the one there is by then.
function usePumpKept(client: KromaClient | null, pump: Pump, pumpRef: RefObject<Pump | null>) {
  useEffect(() => {
    pumpRef.current = pump;
  }, [pump, pumpRef]);
  useEffect(() => {
    if (client) {
      pumpRef.current?.();
    }
  }, [client, pumpRef]);
}

/** What the queue's transfers work with, and `pump`, which starts the titles
 * there is room for. The queue pumps itself when a session opens, a transfer
 * ends, a retry is due or the network is back. */
export function useQueuePump(client: KromaClient | null, parts: PumpParts) {
  const { board, upsertEntry, preparing, prepared } = parts;
  const t = useT();
  const orderFor = useDownloadOrder();
  const askAhead = usePrepareAhead(client, orderFor);
  const wake = useWakeKeeper();
  const pumpRef = useRef<Pump | null>(null);
  const next = useCallback(() => pumpRef.current?.(), []);
  const retry = useRetry(next);
  const rig = useMemo<QueueRig>(
    () => ({ board, t, wake, upsertEntry, preparing, prepared, askAhead, retry, next }),
    [board, t, wake, upsertEntry, preparing, prepared, askAhead, retry, next],
  );

  const pump = useCallback(() => {
    if (client) {
      fillSlots(rig, (item) => ({
        item,
        run: (hooks) => runTransfer(client, orderFor(item), hooks),
        startingProgress: 0,
      }));
    }
  }, [client, rig, orderFor]);
  usePumpKept(client, pump, pumpRef);

  return { rig, pump };
}
