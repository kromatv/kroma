import { setTimeout } from 'node:timers/promises';
import type { Television } from '../apps/app';
import type { Owner } from '../server/owner';
import { addressKeys, connectKeys } from './address-keys';
import { read, readCode, readLarge, readSmall, untilItSays } from './eyes';
import { tryUpTo, until } from './patience';
import type { House } from './viewer';

const CODE = /\b\d{4}\b(?= (?:\S+ )?Waiting)/;
const CODE_SCREEN = /Quick ?Connect|Waiting/;
const FOUR_DIGITS = /^\d{4}$/;
const CODE_MS = 30_000;
const TYPED_MS = 800;
const WRITTEN_MS = 20_000;
const PRESSES = 3;
const OPENING_MS = 60_000;
const ANSWERS_MS = 8000;

/** What a television says when nobody ever signed in on it. */
export const FIRST_SCREEN = /watching/;

const ADDRESS_SCREEN = /Enter your KROMA|example.?kroma/;

async function pressUntil(tv: Television, words: RegExp): Promise<void> {
  await setTimeout(20_000);
  await tryUpTo(PRESSES, async () => {
    await tv.press('Enter');
    return untilItSays(tv, words, ANSWERS_MS).then(
      () => true,
      () => false,
    );
  });
  await untilItSays(tv, words);
}

async function typeAddress(tv: Television, address: string): Promise<void> {
  if (tv.type !== undefined) {
    await tv.type(address);
    await setTimeout(TYPED_MS);
    await tv.press('Enter');
    return;
  }
  await tv.press(...addressKeys(address));
  const port = address.slice(address.indexOf(':'));
  const isWritten = async () => {
    const said = [await read(tv), await readSmall(tv)].join(' ');
    return said.replace(/o/gi, '0').includes(port) || undefined;
  };
  await until(`"${port}" in the address`, WRITTEN_MS, isWritten).catch(() => undefined);
  await tv.press(...connectKeys(address));
}

async function codesOf(tv: Television): Promise<string[]> {
  const alone = await readCode(tv);
  const said = [await readLarge(tv), await read(tv)];
  return [
    ...(FOUR_DIGITS.test(alone) ? [alone] : []),
    ...said.flatMap((words) => CODE.exec(words)?.[0] ?? []),
  ];
}

async function approve(tv: Television, owner: Owner): Promise<void> {
  const refused = new Map<string, string>();
  const approved = async () => {
    const code = (await codesOf(tv)).find((each) => !refused.has(each));
    if (code === undefined) {
      return undefined;
    }
    try {
      await owner.tell('/auth/quickconnect/authorize', { body: { code } });
      return true;
    } catch (error) {
      refused.set(code, `${code}: ${String(error)}`);
      return undefined;
    }
  };
  await until('a code the server knows', CODE_MS, approved).catch((error: unknown) => {
    throw new Error([String(error), ...refused.values()].join('. '));
  });
}

/** Gives a television the address of the house, then has the owner approve the code it shows. */
export async function signInOnTv(tv: Television, { server, owner }: House): Promise<void> {
  await untilItSays(tv, FIRST_SCREEN, OPENING_MS);
  await pressUntil(tv, /Add manually/);
  await tv.press('Enter');
  await untilItSays(tv, ADDRESS_SCREEN);
  await typeAddress(tv, `localhost:${server.port}`);
  await untilItSays(tv, CODE_SCREEN);
  await approve(tv, owner);
}
