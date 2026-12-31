import { setTimeout } from 'node:timers/promises';
import type { Phone, Place } from '../apps/phone';
import type { PhoneSight } from './phone-sight';

const SHOWN_MS = 350;
const MORE = /^Settings$/;
const CLOSE = /^Close$/;
const ROWS = { sound: /^Audio tracks?$/, subtitles: /^Subtitles$/ };
const FILM_UPRIGHT = 0.4;
const FILM_ON_ITS_SIDE = 0.6;
const NO_SCREEN: Place = { x: 0, y: 0, width: 400, height: 800 };

function filmIn(screen: Place): Place {
  const share = screen.height > screen.width ? FILM_UPRIGHT : FILM_ON_ITS_SIDE;
  return { ...screen, height: screen.height * share };
}

/** The player of the phone app, whose controls hide by themselves. */
export class PhonePlayer {
  constructor(
    private readonly phone: Phone,
    private readonly sight: PhoneSight,
  ) {}

  async press(name: RegExp): Promise<void> {
    await this.wake();
    if ((await this.sight.find(name)) === undefined) {
      await this.sight.tap(MORE);
    }
    await this.sight.tap(name);
  }

  async track(kind: keyof typeof ROWS, name: RegExp): Promise<void> {
    await this.sight.choose(ROWS[kind]);
    await this.sight.tap(name);
    if ((await this.sight.find(CLOSE)) !== undefined) {
      await this.sight.tap(CLOSE);
    }
  }

  async isOpen(): Promise<boolean> {
    return (await this.sight.find(/^(Seek bar|Back 10 s|Pause)$/)) !== undefined;
  }

  private async wake(): Promise<void> {
    if ((await this.sight.find(/^(Pause|Play)$/)) === undefined) {
      const [screen] = await this.phone.things();
      await this.phone.tap(filmIn(screen?.place ?? NO_SCREEN));
      await setTimeout(SHOWN_MS);
    }
  }
}
