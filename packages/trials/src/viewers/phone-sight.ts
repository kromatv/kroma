import { setTimeout } from 'node:timers/promises';
import { middleOf, type Phone, type Thing } from '../apps/phone';
import { tryUpTo, until } from './patience';

const LOOK_MS = 20_000;
const SETTLE_MS = 700;
const MOST_SCROLLS = 14;
const MOST_CORRECTIONS = 2;
const BAR_ENDS = ['Home', 'Account'];

function isWhereItWas(before: Thing | undefined, now: Thing | undefined): boolean {
  if (before === undefined || now === undefined) {
    return false;
  }
  const [was, is] = [middleOf(before.place), middleOf(now.place)];
  return was.x === is.x && was.y === is.y;
}

function isUnderPageBar(thing: Thing, frontFirst: readonly Thing[]): boolean {
  const [first, last] = BAR_ENDS.map((end) => frontFirst.find(({ name }) => name === end)?.place);
  if (first === undefined || first.y !== last?.y || first.y === thing.place.y) {
    return false;
  }
  return Math.abs(middleOf(thing.place).y - middleOf(first).y) < first.height;
}

/** Finds things on the screen of a phone by their name, and presses them once they stand still. */
export class PhoneSight {
  constructor(readonly phone: Phone) {}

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
    const isHere = until(`${String(name)} to press`, SETTLE_MS * 3, () => this.within(name));
    await isHere.catch(() => this.scrollTo(name));
    await this.tap(name);
  }

  /** Types `text` in the field just pressed, and again when the phone was too slow for a letter. */
  async write(text: string): Promise<void> {
    await this.phone.type(text);
    await tryUpTo(MOST_CORRECTIONS, async () => {
      await setTimeout(SETTLE_MS);
      if ((await this.texts()).includes(text)) {
        return true;
      }
      await this.phone.erase(text.length);
      await this.phone.type(text);
      return false;
    });
  }

  /** Goes down the page until the thing is there, or until the page goes no further. */
  async scrollTo(name: RegExp): Promise<void> {
    let before = '';
    await tryUpTo(MOST_SCROLLS, async () => {
      const now = JSON.stringify(await this.phone.things());
      if (now === before || (await this.within(name)) !== undefined) {
        return true;
      }
      before = now;
      await this.phone.scroll();
      await setTimeout(SETTLE_MS);
      return false;
    });
  }

  private async within(name: RegExp): Promise<Thing | undefined> {
    const things = (await this.phone.things()).reverse();
    return things.find((thing) => name.test(thing.name) && !isUnderPageBar(thing, things));
  }

  private async nearest(name: RegExp): Promise<Thing | undefined> {
    return (await this.within(name)) ?? this.find(name);
  }

  private async still(name: RegExp): Promise<Thing | undefined> {
    const before = await this.nearest(name);
    await setTimeout(before === undefined ? 0 : SETTLE_MS / 2);
    const now = await this.nearest(name);
    return isWhereItWas(before, now) ? now : undefined;
  }
}
