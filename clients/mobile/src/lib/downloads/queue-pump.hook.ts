import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { type RefObject, useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { useIsTaken } from './ahead/taken.hook';
import type { EntryIndex } from './entries.hook';
import { useLineMeasured } from './pace/line.hook';
import { usePrepareAhead } from './prepare-ahead.hook';
import type { usePreparingIds } from './preparing.hook';
import type { QueueBoard } from './queue-board';
import { fillSlots, type QueueRig } from './queue-transfer';
import { useRetry } from './retry.hook';
import type { HeldTitles } from './smaller/held.hook';
import { useOrderPlanner } from './smaller/order-planner.hook';
import { useWakeKeeper } from './wake-keeper.hook';

type PumpParts = { board: QueueBoard; titles: HeldTitles } & Pick<EntryIndex, 'upsertEntry'> &
  Pick<ReturnType<typeof usePreparingIds>, 'preparing' | 'prepared'>;

type Pump = () => void;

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

function useFailure() {
  const t = useT();
  const isTaken = useIsTaken();
  return useCallback(
    (item: MediaItem) => {
      if (!isTaken(item.id)) {
        Alert.alert(item.metadata?.title ?? item.title, t('offline.failed'));
      }
    },
    [isTaken, t],
  );
}

function useRig(parts: PumpParts, { askAhead, next }: Pick<QueueRig, 'askAhead' | 'next'>) {
  const { board, upsertEntry, preparing, prepared } = parts;
  const failed = useFailure();
  const arrived = useLineMeasured(board.pace);
  const wake = useWakeKeeper();
  const retry = useRetry(next);
  return useMemo<QueueRig>(() => {
    const told = { upsertEntry, preparing, prepared, arrived, failed };
    return { board, wake, askAhead, retry, next, ...told };
  }, [board, wake, upsertEntry, preparing, prepared, askAhead, arrived, failed, retry, next]);
}

/** What the queue's transfers work with, and `pump`, which starts the titles
 * there is room for. The queue pumps itself when a session opens, a transfer
 * ends, a retry is due or the network is back. */
export function useQueuePump(client: KromaClient | null, parts: PumpParts) {
  const { board, titles } = parts;
  const holds = useCallback((itemId: string) => board.holds(itemId), [board]);
  const planner = useOrderPlanner({ client, holds, titles });
  const askAhead = usePrepareAhead(client, planner);
  const pumpRef = useRef<Pump | null>(null);
  const next = useCallback(() => pumpRef.current?.(), []);
  const rig = useRig(parts, { askAhead, next });

  const pump = useCallback(() => {
    if (planner) {
      fillSlots(rig, (item) => ({
        item,
        run: (hooks) => planner.run(item, hooks),
        startingProgress: 0,
      }));
    }
  }, [planner, rig]);
  usePumpKept(client, pump, pumpRef);

  return { rig, pump };
}
