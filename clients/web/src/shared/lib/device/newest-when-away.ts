import type { Health } from '@kromatv/client/media';
import { listen } from '#web/shared/lib/device/listen';
import { watchPageAtRest } from '#web/shared/lib/device/page-at-rest';
import { startAgain } from '#web/shared/lib/device/start-again';
import { tryStorage } from '#web/shared/lib/device/try-storage';
import {
  sameBuild,
  serverStamp,
  stampName,
  type VersionStamp,
} from '#web/shared/lib/device/version-stamp';

const STARTED_FOR = 'kroma.started-for';
const FIRST_LOOK_MS = 60_000;
const NEXT_LOOK_MS = 10 * 60_000;

const isAway = () => document.visibilityState === 'hidden';

/** Which build this tab runs, and how to ask the server for its own. */
export interface Builds {
  runs: VersionStamp;
  readHealth: () => Promise<Health>;
}

function isNewer(server: VersionStamp, runs: VersionStamp): boolean {
  const isNew = tryStorage(() => sessionStorage.getItem(STARTED_FOR) !== stampName(server));
  return isNew === true && !sameBuild(runs, server);
}

function startFor(server: VersionStamp): Promise<void> {
  tryStorage(() => sessionStorage.setItem(STARTED_FOR, stampName(server)));
  return startAgain();
}

/** Moves a tab nobody looks at to the build the server serves now, once per
 *  build, and only while the page is at rest. */
export function startNewestWhenAway({ runs, readHealth }: Builds): void {
  const isAtRest = watchPageAtRest();
  const looks = new Set<ReturnType<typeof setTimeout>>();

  async function look(): Promise<void> {
    const server = isAtRest() ? await readHealth().then(serverStamp, () => null) : null;
    if (server && isNewer(server, runs) && isAway() && isAtRest()) {
      await startFor(server);
    } else if (isAway()) {
      lookIn(NEXT_LOOK_MS);
    }
  }

  function lookIn(ms: number): void {
    looks.add(setTimeout(() => void look(), ms));
  }

  listen(document, 'visibilitychange', () => {
    looks.forEach(clearTimeout);
    looks.clear();
    if (isAway()) {
      lookIn(FIRST_LOOK_MS);
    }
  });
}
