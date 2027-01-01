import { setTimeout } from 'node:timers/promises';
import type { Phone, Thing } from '../apps/phone';
import { inTurn } from '../in-turn';
import { OWNER } from '../server/owner';
import { untilItSays } from './eyes';
import { PhonePlayer } from './phone-player';
import { PhoneSight } from './phone-sight';
import type { Administration, Aim, House, Layout, MenuPage, Slide, Viewer } from './viewer';

const SETTLE_MS = 700;
const LONGEST_NAME = 20;
const KEEP = /^My list$/;
const SAID_VERSION = /^v?\d+\.\d+\.\d+/;
const SHOWN_VERSION = /App version v?\d+\.\d+\.\d+/;
const VERSION = new RegExp(`^App version$|${SAID_VERSION.source}`);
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

function unevenness({ place }: Thing): number {
  return Math.abs(place.width - place.height);
}

/** A person with a phone or a tablet in their hand. */
export class PhoneViewer implements Viewer {
  readonly administration: Administration;
  readonly finger: Viewer['finger'];
  private readonly sight: PhoneSight;
  private readonly player: PhonePlayer;

  constructor(
    readonly app: Phone,
    readonly house: House,
  ) {
    this.finger = app;
    this.sight = new PhoneSight(app);
    this.player = new PhonePlayer(this.sight);
    this.administration = {
      pages: async () => ADMIN_PAGES,
      open: (page) => app.follow(`kroma://admin/${page}`),
    };
  }

  async arrive(): Promise<void> {
    await this.sight.see(FIRST_SCREEN, 90_000);
  }

  async signInWrong(): Promise<string> {
    await this.addServer();
    await this.fillIn('not-the-password');
    return this.sight.see(/invalid|incorrect|wrong/i);
  }

  async signIn(): Promise<void> {
    if ((await this.sight.find(/^Password$/)) === undefined) {
      await this.addServer();
    }
    await this.fillIn(OWNER.password);
  }

  texts(): Promise<string[]> {
    return this.sight.texts();
  }

  see(words: RegExp, longestMs?: number): Promise<string> {
    return this.sight.see(words, longestMs);
  }

  choose(name: RegExp): Promise<void> {
    return this.sight.choose(name);
  }

  async back(): Promise<void> {
    await this.app.back();
    await setTimeout(SETTLE_MS);
  }

  async season(number: number): Promise<void> {
    await this.sight.choose(/^Season \d+$/);
    await this.sight.tap(new RegExp(`^Season ${number}\\b`));
  }

  async keep(): Promise<void> {
    await this.sight.see(KEEP);
    const named = (await this.app.things()).filter(({ name }) => KEEP.test(name));
    const [round] = named.sort((one, two) => unevenness(one) - unevenness(two));
    if (round !== undefined) {
      await this.app.tap(round.place);
      await setTimeout(SETTLE_MS);
    }
  }

  track(kind: 'sound' | 'subtitles', name: RegExp): Promise<void> {
    return this.player.track(kind, name);
  }

  set(row: RegExp, to: RegExp): Promise<void> {
    return this.player.set(row, to);
  }

  async open(page: MenuPage): Promise<void> {
    const before = await this.followed(LINKS[page]);
    if ((await this.sight.texts()).join() === before) {
      await this.followed(LINKS[page]);
    }
  }

  async search(letters: string): Promise<void> {
    await this.sight.tap(/^Search/);
    await this.app.type(letters);
  }

  async speak(language: RegExp): Promise<void> {
    await this.app.follow('kroma://settings/language');
    await this.sight.choose(language);
    await this.app.back();
  }

  async version(): Promise<string> {
    await this.app.follow('kroma://settings');
    await this.sight.scrollTo(VERSION);
    const said = (await this.sight.find(SAID_VERSION))?.name;
    return said ?? untilItSays(this.app, SHOWN_VERSION);
  }

  async layout(): Promise<Layout> {
    const things = await this.app.things();
    const [screen] = [...things].sort((one, two) => two.place.width - one.place.width);
    return { screen: screen?.place ?? { x: 0, y: 0, width: 0, height: 0 }, things };
  }

  openDownloads(): Promise<void> {
    return this.app.follow('kroma://downloads');
  }

  control(name: RegExp, times = 1): Promise<void> {
    return inTurn(Array.from({ length: times }), () => this.player.press(name));
  }

  async slide({ to, of }: Slide): Promise<Aim> {
    await this.player.slide(to / of);
    return { to };
  }

  watching(): Promise<boolean> {
    return this.player.isOpen();
  }

  private async followed(link: string): Promise<string> {
    const before = await this.sight.texts();
    await this.app.follow(link);
    await setTimeout(SETTLE_MS);
    return before.join();
  }

  private async addServer(): Promise<void> {
    await this.sight.tap(/^Add a server$/);
    await this.sight.tap(/^(Server address|example\.kroma\.net)$/);
    await this.sight.write(`${this.app.computer}:${this.house.server.port}`);
    await this.app.enter();
    await this.sight.see(/^Password$/);
  }

  private async fillIn(password: string): Promise<void> {
    await this.sight.tap(/^Email or username$/);
    await this.app.erase(LONGEST_NAME);
    await this.sight.write(OWNER.username);
    if ((await this.sight.find(/^Password$/)) === undefined) {
      await this.app.enter();
    }
    await this.sight.tap(/^Password$/);
    await this.app.erase(LONGEST_NAME);
    await this.app.type(password);
    await this.app.enter();
  }
}
