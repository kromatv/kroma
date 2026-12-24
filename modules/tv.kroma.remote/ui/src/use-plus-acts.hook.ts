import { useAdminHost, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import {
  type Every,
  type PlusOutcome,
  useActivate,
  useBuy,
  useManage,
  useNewKey,
  useRelease,
} from './api.gen';
import { PROBLEM } from './plus-problem';

interface Told {
  key: string | null;
  problem: string | null;
}

export interface PlusActs {
  /** What the last act left to say: a key shown this once, or why it failed. */
  told: Told;
  busy: boolean;
  activate: (key: string) => Promise<void>;
  newKey: () => Promise<void>;
  release: () => Promise<void>;
  buy: (plan: string, every: Every) => Promise<void>;
  manage: () => Promise<void>;
}

/** What an administrator can do about the licence, one act at a time. A page
 *  the licence service answers with is opened by the shell. A licence that comes
 *  turns the direct connection on too when `direct` is set. */
export function usePlusActs({ direct }: Readonly<{ direct: boolean }>): PlusActs {
  const t = useT();
  const { openShop } = useAdminHost();
  const [told, setTold] = useState<Told>({ key: null, problem: null });
  const activate = useActivate();
  const newKey = useNewKey();
  const release = useRelease();
  const buy = useBuy();
  const manage = useManage();
  const tell = async (asked: Promise<PlusOutcome | undefined>) => {
    const { key = null, problem, url } = (await asked) ?? { problem: 'refused' };
    setTold({ key, problem: problem ? t(PROBLEM[problem]) : null });
    if (url) {
      openShop?.(url);
    }
  };
  return {
    told,
    busy: [activate, newKey, release, buy, manage].some((act) => act.busy),
    activate: (key) => tell(activate.run({ key, direct })),
    newKey: () => tell(newKey.run()),
    release: () => tell(release.run()),
    buy: (plan, every) => tell(buy.run({ plan, every, direct })),
    manage: () => tell(manage.run()),
  };
}
