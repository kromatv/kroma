import type { KromaClient } from '@kromatv/client';
import type { Translate } from '@kromatv/i18n';
import type { GoogleCastBridge } from './bridge';
import type { GoogleCastFailure } from './casting';

/** What a session is built on. `absolute` turns a URL the client built into
 *  one the TV can fetch (a browser's may be relative to the page); `onFailure`
 *  hears a title the TV gave up on by itself, after every rung was tried;
 *  `onRest` hears a title that pauses, or leaves the TV, once its position is
 *  with the server; `mine` names the title this device had put on a TV when it
 *  was last closed, which is taken back once the TV is heard playing it. */
export interface GoogleCastSessionOptions {
  bridge: GoogleCastBridge;
  client: KromaClient;
  t: Translate;
  absolute?: (url: string) => string;
  masterStart?: (url: string, requestedSec: number) => Promise<number>;
  now?: () => number;
  onFailure?: (failure: GoogleCastFailure) => void;
  onRest?: () => void;
  mine?: () => string | null;
}
