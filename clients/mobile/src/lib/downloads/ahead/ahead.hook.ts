import type { MediaItem } from '@kromatv/client/media';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useCallback, useMemo, useState } from 'react';
import type { DownloadAccount } from '../owners';
import { removeEach } from '../watched';
import type { AheadPlan } from './plan';
import { type AheadRoom, aheadRoom, keepAheadRoom } from './room';
import { everyTaken, keepTaken, takenFor } from './taken';

interface Queue {
  holds: (itemId: string) => boolean;
  enqueue: (item: MediaItem) => void;
  cancel: (itemId: string) => void;
  remove: (itemId: string) => Promise<void>;
}

/** What the phone downloads by itself for the account, within `room`. */
export interface Ahead {
  room: AheadRoom;
  taken: readonly string[];
  /** Turned off, it leaves what is on the phone to the viewer. */
  setRoom: (room: AheadRoom) => void;
  follow: (plan: AheadPlan) => Promise<void>;
  /** Stops its transfers, to be taken again another time. `chosen` is a title
   * the viewer downloads by hand: from then on it is theirs. */
  standAside: (chosen?: string) => void;
}

function useTaken(account: DownloadAccount | null) {
  const store = useDeviceStore();
  const [everyone, setEveryone] = useState(() => everyTaken(store));
  const now = useCallback(() => takenFor(everyTaken(store), account), [account, store]);
  const keep = useCallback(
    (itemIds: readonly string[]) => {
      if (account) {
        keepTaken(store, account, itemIds);
        setEveryone(everyTaken(store));
      }
    },
    [account, store],
  );
  return { taken: takenFor(everyone, account), now, keep };
}

function useRoom() {
  const store = useDeviceStore();
  const [room, setRoom] = useState(() => aheadRoom(store));
  const choose = useCallback(
    (next: AheadRoom) => {
      keepAheadRoom(store, next);
      setRoom(next);
    },
    [store],
  );
  return { room, choose };
}

type Kept = Pick<ReturnType<typeof useTaken>, 'now' | 'keep'>;

function useStandAside({ now, keep }: Kept, { holds, cancel }: Queue) {
  return useCallback(
    (chosen?: string) => {
      const others = now().filter((id) => id !== chosen);
      const moving = others.filter(holds);
      moving.forEach(cancel);
      keep(others.filter((id) => !moving.includes(id)));
    },
    [cancel, holds, keep, now],
  );
}

function useFollow({ keep }: Kept, { enqueue, remove }: Queue) {
  return useCallback(
    async (plan: AheadPlan) => {
      keep(plan.taken);
      await removeEach(plan.drop, remove);
      plan.take.forEach(enqueue);
    },
    [enqueue, keep, remove],
  );
}

/** The titles the phone downloads by itself, beside those downloaded by hand in
 * the same queue. */
export function useAhead(account: DownloadAccount | null, queue: Queue): Ahead {
  const { taken, ...kept } = useTaken(account);
  const { room, choose } = useRoom();
  const { keep } = kept;
  const standAside = useStandAside(kept, queue);
  const follow = useFollow(kept, queue);

  const setRoom = useCallback(
    (next: AheadRoom) => {
      choose(next);
      if (next === 0) {
        standAside();
        keep([]);
      }
    },
    [choose, keep, standAside],
  );

  return useMemo(
    () => ({ room, taken, setRoom, follow, standAside }),
    [room, taken, setRoom, follow, standAside],
  );
}
