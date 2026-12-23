import { logFailure } from '@kromatv/relay-grant';
import type { D1Database } from '../database';
import { type EmailSender, type Postman, postmanOf, SUPPORT } from '../mail/postman';
import { type ChosenStore, chosenStore } from '../names/chosen-store';
import { leadsTo } from '../names/own-domain';
import { look } from './look';
import { type Address, type LookStore, lookStore } from './look-store';
import { stoppedLetter } from './stopped-letter';

const IN_A_ROW = 2;
const AT_ONCE = 3;
const MOST = 200;
const APART_SECS = 12 * 60 * 60;

/** What the administrator of a stopped server reads. */
const REASON =
  'Something other than KROMA answered at the address of this server two days in a row. If this is a mistake, write to support@kroma.tv.';

/** The settings the looks from outside are made with. */
export interface OutsideEnv {
  PLUS_DB: D1Database;
  EMAIL: EmailSender;
  PUBLIC_URL: string;
}

interface Watch {
  store: LookStore & Pick<ChosenStore, 'attach'>;
  post: Postman;
  operator: string;
  now: number;
}

/** Every host a server is reached by. A domain that leads elsewhere by now is taken away from
 *  the licence: whatever is there is no longer this server. */
async function hostsOf({ store }: Watch, { licence, host, domain }: Address): Promise<string[]> {
  if (domain === null) {
    return [host];
  }
  const isLed = await leadsTo(domain, host);
  if (isLed === false) {
    await store.attach(licence, null);
  }
  return isLed ? [host, domain] : [host];
}

async function visit(watch: Watch, address: Address): Promise<void> {
  const { store, post, operator, now } = watch;
  const { licence } = address;
  const hosts = await hostsOf(watch, address);
  const seen = await Promise.all(hosts.map(async (host) => ({ host, found: await look(host) })));
  const other = seen.find(({ found }) => found === 'other');
  const known = other ?? seen.find(({ found }) => found === 'kroma');
  const strange = await store.saw({ licence, found: known?.found ?? 'nothing', now });
  if (other && strange >= IN_A_ROW) {
    await store.stop(licence, REASON);
    await post(SUPPORT, stoppedLetter({ licence, host: other.host }, operator));
  }
}

/** Opens every address of every server once a day, and stops the relay for a licence whose server
 *  showed something other than KROMA twice in a row. One that fails does not stop the others. */
export async function lookFromOutside(env: OutsideEnv, now: number): Promise<void> {
  const store = { ...lookStore(env.PLUS_DB), ...chosenStore(env.PLUS_DB) };
  const operator = new URL('/operator', env.PUBLIC_URL).href;
  const watch = { store, post: postmanOf(env.EMAIL), operator, now };
  const due = await store.due(now - APART_SECS, MOST);
  const next = async (): Promise<void> => {
    const address = due.shift();
    if (address) {
      await visit(watch, address).catch((error: unknown) => logFailure('plus.outside', error));
      await next();
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, next));
}
