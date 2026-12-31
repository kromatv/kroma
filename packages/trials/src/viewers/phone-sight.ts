import { setTimeout } from 'node:timers/promises';
import { middleOf, type Phone, type Thing } from '../apps/phone';
import { tryUpTo, until } from './patience';

const LOOK_MS = 20_000;
const SETTLE_MS = 700;
const MOST_SCROLLS = 6;

function isWhereItWas(before: Thing | undefined, now: Thing | undefined): boolean {
  if (before === undefined || now === undefined) {
    return false;
  }
  const [was, is] = [middleOf(before.place), middleOf(now.place)];
  return was.x === is.x && was.y === is.y;
}

/** Finds things on the screen of a phone by their name, and presses them once they stand still. */
export class PhoneSight {
  constructor(private readonly phone: Phone) {}

  async texts(): Promise<string[]> {
    return (await this.phone.things()).map(({ name }) => name);
  }

  /** The thing in front whose name matches. */
  async find(name: RegExp): Promise<Thing | undefined> {
    return (await this.phone.things()).reverse().find((thing) => name.test(thing.name));
  }

  /** Waits until something on screen matches, further down the page too, and gives its name. */
  async see(words: RegExp, longestMs = LOOK_MS): Promise<string> {
    const look = async () => (await this.find(words))?.name;
    try {
      return await until(`"${words.source}"`, longestMs / 2, look);
    } catch {
      await this.scrollTo(words);
      return until(`"${words.source}"`, longestMs / 2, look);
    }
  }

  async tap(name: RegExp): Promise<void> {
    const thing = await until(`${String(name)} to press`, LOOK_MS, () => this.still(name));
    await this.phone.tap(thing.place);
    await setTimeout(SETTLE_MS);
  }

  /** `tap`, further down the page too. */
  async choose(name: RegExp): Promise<void> {
    const isHere = until(`${String(name)} to press`, SETTLE_MS * 3, () => this.find(name));
    await isHere.catch(() => this.scrollTo(name));
    await this.tap(name);
  }

  async scrollTo(name: RegExp): Promise<void> {
    await tryUpTo(MOST_SCROLLS, async () => {
      if ((await this.find(name)) !== undefined) {
        return true;
      }
      await this.phone.scroll();
      await setTimeout(SETTLE_MS);
      return false;
    });
  }

  private async still(name: RegExp): Promise<Thing | undefined> {
    const before = await this.find(name);
    await setTimeout(before === undefined ? 0 : SETTLE_MS / 2);
    const now = await this.find(name);
    return isWhereItWas(before, now) ? now : undefined;
  }
}
