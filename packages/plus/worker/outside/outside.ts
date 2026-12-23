import { logFailure } from '@kromatv/relay-grant';
import type { D1Database } from '../database';
import { type EmailSender, type Postman, postmanOf, SUPPORT } from '../mail/postman';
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
  store: LookStore;
  post: Postman;
  operator: string;
  now: number;
}

async function visit({ store, post, operator, now }: Watch, address: Address): Promise<void> {
  const { licence, host } = address;
  const strange = await store.saw({ licence, found: await look(host), now });
  if (strange >= IN_A_ROW) {
    await store.stop(licence, REASON);
    await post(SUPPORT, stoppedLetter(address, operator));
  }
}

/** Opens the address of every server once a day, and stops the relay for a licence whose server
 *  showed something other than KROMA twice in a row. One that fails does not stop the others. */
export async function lookFromOutside(env: OutsideEnv, now: number): Promise<void> {
  const store = lookStore(env.PLUS_DB);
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
