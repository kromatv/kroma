import type { MediaItem } from '@kromatv/client/media';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useCallback, useMemo, useState } from 'react';
import type { DownloadAccount } from '../owners';
import { type HeldTitle, heldTitles, hold, letGo } from './held';

export interface HeldTitles {
  held: HeldTitle[];
  keep: (item: MediaItem, made: boolean) => void;
  forget: (itemId: string) => void;
}

/** The titles `account` downloads in their smaller size, kept on the device. */
export function useHeldTitles(account: DownloadAccount | null): HeldTitles {
  const store = useDeviceStore();
  const [everyone, setEveryone] = useState(() => heldTitles(store));

  const keep = useCallback(
    (item: MediaItem, made: boolean) => {
      if (account) {
        const { serverUrl, userId } = account;
        hold(store, { serverUrl, userId, item, made });
        setEveryone(heldTitles(store));
      }
    },
    [account, store],
  );

  const forget = useCallback(
    (itemId: string) => {
      letGo(store, itemId);
      setEveryone(heldTitles(store));
    },
    [store],
  );

  const held = useMemo(() => everyone.filter((title) => isOf(title, account)), [everyone, account]);
  return { held, keep, forget };
}

const isOf = (title: HeldTitle, account: DownloadAccount | null) =>
  title.serverUrl === account?.serverUrl && title.userId === account.userId;
