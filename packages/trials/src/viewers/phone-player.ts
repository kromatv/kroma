import { setTimeout } from 'node:timers/promises';
import type { Place } from '../apps/phone';
import { tryUpTo, until } from './patience';
import { seekBarIn } from './phone-seek-bar';
import type { PhoneSight } from './phone-sight';

const SHOWN_MS = 350;
const BAR_MS = 5000;
const HIDDEN_MS = 8000;
const AGAIN_MS = 250;
const PRESSES = 3;
const PLAYING = /^(Pause|Play)$/;
const MORE = /^Settings$/;
const CLOSE = /^Close$/;
// The icon of a row is read as a letter or two where the letters are read off the picture.
const ROWS = {
  sound: /^(\S{1,3} )?Audio tracks?(:|$)/,
  subtitles: /^(\S{1,3} )?Subtitles(:|$)/,
};
const FILM_UPRIGHT = 0.4;
const FILM_ON_ITS_SIDE = 0.6;
const NO_SCREEN: Place = { x: 0, y: 0, width: 400, height: 800 };

function filmIn(screen: Place): Place {
  const share = screen.height > screen.width ? FILM_UPRIGHT : FILM_ON_ITS_SIDE;
  return { ...screen, height: screen.height * share };
}

/** The player of the phone app, whose controls hide by themselves. */
export class PhonePlayer {
  constructor(private readonly sight: PhoneSight) {}

  /** Presses a control on the picture, as quickly as a finger does when more than once, or in the
   * panel for one that is not there. */
  async press(name: RegExp, times = 1): Promise<void> {
    let place: Place | undefined;
    await tryUpTo(PRESSES, async () => {
      place = await this.shown(name);
      return place !== undefined;
    });
    if (place === undefined) {
      await this.wake();
      await this.sight.tap(MORE);
      await this.sight.tap(name);
      return;
    }
    await this.tapAgain(place, times);
  }

  /** Presses the seek bar at a share of its length. */
  async slide(share: number): Promise<void> {
    const { phone } = this.sight;
    const shown = async () => seekBarIn(await phone.things());
    if ((await shown()) === undefined) {
      await this.wake();
    }
    const { x, y, width, height } = await until('the seek bar', BAR_MS, shown);
    await phone.tap({ x: x + width * share, y, width: 0, height });
  }

  async track(kind: keyof typeof ROWS, name: RegExp): Promise<void> {
    await this.sight.choose(ROWS[kind]);
    await this.sight.tap(name);
    await this.closePanel();
  }

  async set(row: RegExp, to: RegExp): Promise<void> {
    await this.wake();
    await this.sight.tap(MORE);
    await this.sight.choose(row);
    await this.sight.tap(to);
    await this.closePanel();
  }

  async isOpen(): Promise<boolean> {
    return (await this.sight.find(/^(Now playing|Back 10 s|Pause)$/)) !== undefined;
  }

  private async closePanel(): Promise<void> {
    if ((await this.sight.find(CLOSE)) !== undefined) {
      await this.sight.tap(CLOSE);
    }
  }

  private async tapAgain(place: Place, times: number): Promise<void> {
    await this.sight.phone.tap(place);
    if (times > 1) {
      await setTimeout(AGAIN_MS);
      await this.tapAgain(place, times - 1);
    }
  }

  // Where looking takes seconds, controls seen on the picture can be gone before a finger is down.
  private async shown(name: RegExp): Promise<Place | undefined> {
    await until('the controls hide', HIDDEN_MS, async () => !(await this.isAwake()) || undefined)
      .then(() => this.touch())
      .catch(() => undefined);
    return (await this.sight.find(name))?.place;
  }

  private async isAwake(): Promise<boolean> {
    return (await this.sight.find(PLAYING)) !== undefined;
  }

  private async wake(): Promise<void> {
    if (!(await this.isAwake())) {
      await this.touch();
    }
  }

  private async touch(): Promise<void> {
    const { phone } = this.sight;
    const [screen] = await phone.things();
    await phone.tap(filmIn(screen?.place ?? NO_SCREEN));
    await setTimeout(SHOWN_MS);
  }
}
