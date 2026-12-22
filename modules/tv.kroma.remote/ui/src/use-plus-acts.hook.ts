import { useAdminHost, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import {
  type PlusOutcome,
  type Problem,
  useActivate,
  useBuy,
  useManage,
  useNewKey,
  useRelease,
} from './api.gen';

const REFUSED = 'admin.plusRefused';

const PROBLEM = {
  unsupported: REFUSED,
  unreachable: 'admin.plusUnreachable',
  unknownKey: 'admin.plusUnknownKey',
  alreadyLicensed: 'admin.plusAlreadyLicensed',
  movedTooOften: 'admin.plusMovedTooOften',
  noLicence: REFUSED,
  notOnSale: 'admin.plusNotOnSale',
  notPaidHere: REFUSED,
  tooManyRequests: 'admin.plusTooManyRequests',
  refused: REFUSED,
} as const satisfies Record<Problem, `admin.${string}`>;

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
  buy: (plan: string) => Promise<void>;
  manage: () => Promise<void>;
}

/** What an administrator can do about the licence, one act at a time. A page
 *  the licence service answers with is opened by the shell. */
export function usePlusActs(): PlusActs {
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
    activate: (key) => tell(activate.run({ key })),
    newKey: () => tell(newKey.run()),
    release: () => tell(release.run()),
    buy: (plan) => tell(buy.run({ plan })),
    manage: () => tell(manage.run()),
  };
}
