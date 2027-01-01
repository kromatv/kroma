import { setTimeout } from 'node:timers/promises';
import type { RemoteKey, Television } from '../apps/app';
import { inTurn } from '../in-turn';
import { untilItSays } from './eyes';
import { tryUpTo } from './patience';
import { Remote, type Wanted } from './remote';
import { SameWays } from './same-ways';
import type { Stop } from './screen';
import { FIRST_SCREEN, signInOnTv } from './tv-sign-in';
import type { Aim, House, MenuPage, Slide, Sofa, Viewer } from './viewer';

const LANGUAGE_ROW = /^(Language|Langue|اللغة)$/;
const PRESSES_HOME = 6;
const CARD_LOOKS = 5;
const HOME = /^(Home|Accueil|الرئيسية)$/;
const HOME_IN_PICTURE = /\b(Movies|Series|For you)\b/;
const SLIDE_PRESSES = 9;
const STEP_S = 10;
// Slower than a key held down, which goes further at each repeat, and quick enough for one jump.
const STEP_MS = 400;
const MENU_ENDS_AT = 120;

function inMenu({ box }: Stop): boolean {
  return box.y < MENU_ENDS_AT;
}

/** A person on the sofa in front of a television, with its remote. The code it shows to sign in is
 * approved by the owner of the house. */
export class TvViewer extends SameWays implements Viewer {
  private readonly remote: Remote;

  constructor(
    readonly app: Television,
    readonly house: House,
  ) {
    super();
    this.remote = new Remote(app, house.owner);
  }

  get sofa(): Sofa | undefined {
    const { more } = this.app;
    return more && { remote: this.remote, more, drawsLetters: this.app.search !== undefined };
  }

  async arrive(): Promise<void> {
    await untilItSays(this.app, FIRST_SCREEN, 60_000);
  }

  signIn(): Promise<void> {
    return signInOnTv(this.app, this.house);
  }

  texts(): Promise<string[]> {
    return this.remote.texts();
  }

  see(words: RegExp, longestMs?: number): Promise<string> {
    return this.remote.see(words, longestMs);
  }

  seeOlderHome(longestMs: number): Promise<string> {
    return untilItSays(this.app, HOME_IN_PICTURE, longestMs);
  }

  choose(wanted: Wanted): Promise<void> {
    return this.remote.choose(wanted);
  }

  back(): Promise<void> {
    return this.remote.press('Back');
  }

  async open(page: MenuPage): Promise<void> {
    await this.toMenu();
    await this.remote.choose((stop) => stop.label === page && inMenu(stop));
  }

  search(letters: string): Promise<void> {
    if (this.app.search !== undefined) {
      return this.app.search(letters);
    }
    return inTurn(Array.from(letters.toUpperCase()), (letter) =>
      this.remote.choose(new RegExp(`^${letter}$`)),
    );
  }

  async speak(language: RegExp): Promise<void> {
    await this.remote.choose(/^Max$/);
    await this.remote.choose(LANGUAGE_ROW);
    await this.remote.choose(language);
    await this.toMenu();
  }

  async version(): Promise<string> {
    await this.open('Home');
    await this.remote.choose(/^Max$/);
    await this.remote.choose(/^About$/);
    return this.see(/^v\d+\.\d+\.\d+/);
  }

  async control(name: RegExp, times = 1): Promise<void> {
    await this.putResumeCardAway();
    await this.app.press('Up');
    await inTurn(Array.from({ length: times }), async () => {
      await this.remote.goTo(name);
      await this.app.press('Enter');
    });
  }

  async slide({ from, to }: Slide): Promise<Aim> {
    await this.putResumeCardAway();
    await this.app.press('Up');
    await this.remote.goTo(/^Seek bar$/);
    const key: RemoteKey = to > from ? 'Right' : 'Left';
    await inTurn(Array.from({ length: SLIDE_PRESSES }), () => this.step(key));
    return { by: Math.sign(to - from) * SLIDE_PRESSES * STEP_S };
  }

  filmSecond(): Promise<number | undefined> {
    return this.remote.filmSecond();
  }

  async watching(): Promise<boolean> {
    return (await this.remote.stops()).some(({ label }) => label === 'Seek bar');
  }

  private async step(key: RemoteKey): Promise<void> {
    const began = Date.now();
    await this.app.press(key);
    await setTimeout(Math.max(0, began + STEP_MS - Date.now()));
  }

  // The card goes by itself after a few seconds, so it may leave at any moment.
  private async putResumeCardAway(): Promise<void> {
    await tryUpTo(CARD_LOOKS, async () => {
      const stops = await this.remote.stops();
      if (!stops.some(({ label }) => label === 'Restart')) {
        return true;
      }
      const isReached = stops.some(({ label, focused }) => focused && label === 'Resume');
      await this.remote.press(isReached ? 'Enter' : 'Right');
      return false;
    });
  }

  private async toMenu(): Promise<void> {
    const isThere = await tryUpTo(PRESSES_HOME, async () => {
      const stops = await this.remote.stops();
      const isShown = stops.some((stop) => HOME.test(stop.label) && inMenu(stop));
      await (isShown ? undefined : this.back());
      return isShown;
    });
    if (!isThere) {
      throw new Error('the way back never led to the menu');
    }
  }
}
