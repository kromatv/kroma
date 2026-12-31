import { setTimeout } from 'node:timers/promises';
import type { Phone, Place, Thing } from '../apps/phone';
import { OWNER } from '../server/owner';
import { until } from './patience';
import type { House, MenuPage, Viewer } from './viewer';

const LOOK_MS = 20_000;
const SETTLE_MS = 700;
const MORE = /^Settings$/;
const MOST_SCROLLS = 6;
const FILM_UPRIGHT = 0.4;
const FILM_ON_ITS_SIDE = 0.6;
const ROWS = { sound: /^Audio tracks?$/, subtitles: /^Subtitles$/ };
const KEEP = /^My list$/;
const EMPTY = '\b'.repeat(20);
const FIRST_SCREEN = /^(Add a server|Add a profile)$/;
const LINKS: Record<MenuPage, string> = {
  Home: 'kroma:///',
  Movies: 'kroma://films',
  Series: 'kroma://series',
  Genres: 'kroma://genres',
  'My list': 'kroma://mylist',
  Search: 'kroma://search',
};

const ADMIN_PAGES =
  'ai backup dashboard features general history home import jobs libraries logs modules monitoring network notifications performance pipeline reports requests storage transcoder updates users'.split(
    ' ',
  );

function middle({ place }: Thing): string {
  return `${place.x + place.width / 2},${place.y + place.height / 2}`;
}

function filmIn(screen: Place = { x: 0, y: 0, width: 400, height: 800 }): Place {
  const share = screen.height > screen.width ? FILM_UPRIGHT : FILM_ON_ITS_SIDE;
  return { ...screen, height: screen.height * share };
}

function unevenness({ place }: Thing): number {
  return Math.abs(place.width - place.height);
}

/** A person with a phone or a tablet in their hand. */
export function phoneViewer(phone: Phone, house: House): Viewer {
  const texts = async () => (await phone.things()).map(({ name }) => name);

  const find = async (name: RegExp) =>
    (await phone.things()).filter((thing) => name.test(thing.name)).at(-1);

  const still = async (name: RegExp): Promise<Thing | undefined> => {
    const first = await find(name);
    await setTimeout(first === undefined ? 0 : SETTLE_MS / 2);
    const second = await find(name);
    const same = first !== undefined && second !== undefined && middle(first) === middle(second);
    return same ? second : undefined;
  };

  const tap = async (name: RegExp) => {
    const thing = await until(`${String(name)} to press`, LOOK_MS, () => still(name));
    await phone.tap(thing.place);
    await setTimeout(SETTLE_MS);
  };

  const scrollTo = async (name: RegExp) => {
    for (let scrolls = 0; scrolls < MOST_SCROLLS; scrolls += 1) {
      if ((await find(name)) !== undefined) {
        return;
      }
      await phone.scroll();
      await setTimeout(SETTLE_MS);
    }
  };

  const see = async (words: RegExp, longestMs = LOOK_MS) => {
    const look = async () => (await texts()).find((name) => words.test(name));
    try {
      return await until(`"${words.source}"`, longestMs / 2, look);
    } catch {
      await scrollTo(words);
      return until(`"${words.source}"`, longestMs / 2, look);
    }
  };

  const choose = async (name: RegExp) => {
    await until(`${String(name)} to press`, SETTLE_MS * 3, () => find(name)).catch(() =>
      scrollTo(name),
    );
    await tap(name);
  };

  const fillIn = async (password: string) => {
    await tap(/^Email or username$/);
    await phone.type(EMPTY + OWNER.username);
    await tap(/^Password$/);
    await phone.type(`${EMPTY}${password}\n`);
  };

  const addServer = async () => {
    await tap(/^Add a server$/);
    await tap(/^(Server address|example\.kroma\.net)$/);
    await phone.type(`${phone.computer}:${house.server.port}\n`);
    await see(/^Password$/);
  };

  const wake = async () => {
    const shown = await find(/^(Pause|Play)$/);
    if (shown === undefined) {
      const [screen] = await phone.things();
      await phone.tap(filmIn(screen?.place));
      await setTimeout(SETTLE_MS / 2);
    }
  };

  return {
    app: phone,
    house,
    texts,
    see,
    choose,
    arrive: async () => {
      await see(FIRST_SCREEN, 90_000);
    },
    signInWrong: async () => {
      await addServer();
      await fillIn('not-the-password');
      return see(/invalid|incorrect|wrong/i);
    },
    signIn: async () => {
      if ((await find(/^Password$/)) === undefined) {
        await addServer();
      }
      await fillIn(OWNER.password);
    },
    back: async () => {
      await phone.back();
      await setTimeout(SETTLE_MS);
    },
    season: async (number) => {
      await choose(/^Season \d+$/);
      await tap(new RegExp(`^Season ${number}\\b`));
    },
    keep: async () => {
      await see(KEEP);
      const named = (await phone.things()).filter(({ name }) => KEEP.test(name));
      const [round] = named.sort((one, two) => unevenness(one) - unevenness(two));
      await phone.tap(round?.place ?? filmIn());
      await setTimeout(SETTLE_MS);
    },
    track: async (kind, name) => {
      await choose(ROWS[kind]);
      await tap(name);
      await ((await find(/^Close$/)) === undefined ? undefined : tap(/^Close$/));
    },
    open: async (page) => {
      const before = (await texts()).join();
      await phone.follow(LINKS[page]);
      await setTimeout(SETTLE_MS);
      if ((await texts()).join() === before) {
        await phone.follow(LINKS[page]);
        await setTimeout(SETTLE_MS);
      }
    },
    search: async (letters) => {
      await tap(/^Search/);
      await phone.type(letters);
    },
    speak: async (language) => {
      await phone.follow('kroma://settings/language');
      await choose(language);
      await phone.back();
    },
    version: async () => {
      await phone.follow('kroma://settings');
      await scrollTo(/^v?\d+\.\d+\.\d+/);
      return see(/^v?\d+\.\d+\.\d+/);
    },
    layout: async () => {
      const things = await phone.things();
      const [screen] = [...things].sort((one, two) => two.place.width - one.place.width);
      return { screen: screen?.place ?? { x: 0, y: 0, width: 0, height: 0 }, things };
    },
    administration: {
      pages: async () => ADMIN_PAGES,
      open: async (page) => phone.follow(`kroma://admin/${page}`),
    },
    openDownloads: async () => phone.follow('kroma://downloads'),
    control: async (name, times = 1) => {
      for (let time = 0; time < times; time += 1) {
        await wake();
        await ((await find(name)) === undefined ? tap(MORE) : undefined);
        await tap(name);
      }
    },
    watching: async () => (await find(/^(Seek bar|Back 10 s|Pause)$/)) !== undefined,
  };
}
