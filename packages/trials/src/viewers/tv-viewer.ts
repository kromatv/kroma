import { setTimeout } from 'node:timers/promises';
import type { Television } from '../apps/app';
import { addressKeys, connectKeys } from './address-keys';
import { read, readLarge, untilItSays } from './eyes';
import { until } from './patience';
import { type Remote, remoteOf } from './remote';
import { sameWays } from './same-ways';
import type { Stop } from './screen';
import type { House, MenuPage, Viewer } from './viewer';

const CODE = /\b\d{4}\b(?= (?:\S+ )?Waiting)/;
const FIRST_SCREEN = /watching/;
const LANGUAGE_ROW = /^(Language|Langue|اللغة)$/;
const CODE_MS = 30_000;
const TYPED_MS = 800;
const PRESSES_HOME = 6;
const HOME = /^(Home|Accueil|الرئيسية)$/;
const MENU_ENDS_AT = 120;

function menu(page: MenuPage): (stop: Stop) => boolean {
  return ({ label, box }) => label === page && box.y < MENU_ENDS_AT;
}

async function toMenu(remote: Remote): Promise<void> {
  for (let presses = 0; presses < PRESSES_HOME; presses += 1) {
    if ((await remote.stops()).some(({ label, box }) => HOME.test(label) && box.y < MENU_ENDS_AT)) {
      return;
    }
    await remote.back();
  }
  throw new Error('the way back never led to the menu');
}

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

async function signIn(tv: Television, { server, owner }: House): Promise<void> {
  const address = `localhost:${server.port}`;
  await untilItSays(tv, FIRST_SCREEN);
  await tv.press('Enter');
  await untilItSays(tv, /Add manually/);
  await tv.press('Enter');
  await untilItSays(tv, /Enter your KROMA server/);
  await typeAddress(tv, address);
  await untilItSays(tv, CODE);
  await until('a code the server knows', CODE_MS, async () => {
    const code = CODE.exec(await readLarge(tv))?.[0] ?? CODE.exec(await read(tv))?.[0];
    return owner.tell('/auth/quickconnect/authorize', { body: { code } }).then(
      () => true,
      () => undefined,
    );
  });
}

/** A person on the sofa in front of `tv`, with its remote. The code it shows to sign in is approved
 * by the owner of the house. */
export function tvViewer(tv: Television, house: House): Viewer {
  const remote = remoteOf(tv, house.owner);
  const open = async (page: MenuPage) => {
    await toMenu(remote);
    await remote.choose(menu(page));
  };
  const control = async (name: RegExp, times = 1) => {
    await tv.press('Up');
    await remote.goTo(name);
    await tv.press(...Array.from({ length: times }, () => 'Enter' as const));
  };
  return {
    ...remote,
    ...sameWays({ ...remote, control }),
    control,
    app: tv,
    house,
    arrive: async () => {
      await untilItSays(tv, FIRST_SCREEN, 60_000);
    },
    signIn: () => signIn(tv, house),
    open,
    search: async (letters) => {
      for (const letter of letters.toUpperCase()) {
        await remote.choose(new RegExp(`^${letter}$`));
      }
    },
    speak: async (language) => {
      await remote.choose(/^Max$/);
      await remote.choose(LANGUAGE_ROW);
      await remote.choose(language);
      await toMenu(remote);
    },
    version: async () => {
      await open('Home');
      await remote.choose(/^Max$/);
      await remote.choose(/^About$/);
      return remote.see(/^v\d+\.\d+\.\d+/);
    },
    watching: async () => (await remote.stops()).some(({ label }) => label === 'Seek bar'),
  };
}
