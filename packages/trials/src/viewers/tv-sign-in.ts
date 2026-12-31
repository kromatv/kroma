import { setTimeout } from 'node:timers/promises';
import type { Television } from '../apps/app';
import { addressKeys, connectKeys } from './address-keys';
import { read, readLarge, untilItSays } from './eyes';
import { until } from './patience';
import type { House } from './viewer';

const CODE = /\b\d{4}\b(?= (?:\S+ )?Waiting)/;
const CODE_MS = 30_000;
const TYPED_MS = 800;

/** What a television says when nobody ever signed in on it. */
export const FIRST_SCREEN = /watching/;

async function typeAddress(tv: Television, address: string): Promise<void> {
  if (tv.type !== undefined) {
    await tv.type(address);
    await setTimeout(TYPED_MS);
    await tv.press('Enter');
    return;
  }
  await tv.press(...addressKeys(address));
  await untilItSays(tv, new RegExp(address.slice(address.indexOf(':'))));
  await tv.press(...connectKeys(address));
}

/** Gives a television the address of the house, then has the owner approve the code it shows. */
export async function signInOnTv(tv: Television, { server, owner }: House): Promise<void> {
  await untilItSays(tv, FIRST_SCREEN);
  await tv.press('Enter');
  await untilItSays(tv, /Add manually/);
  await tv.press('Enter');
  await untilItSays(tv, /Enter your KROMA server/);
  await typeAddress(tv, `localhost:${server.port}`);
  await untilItSays(tv, CODE);
  await until('a code the server knows', CODE_MS, async () => {
    const code = CODE.exec(await readLarge(tv))?.[0] ?? CODE.exec(await read(tv))?.[0];
    return owner.tell('/auth/quickconnect/authorize', { body: { code } }).then(
      () => true,
      () => undefined,
    );
  });
}
