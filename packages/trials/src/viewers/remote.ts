import { setTimeout } from 'node:timers/promises';
import type { Screen, ScreenBox } from '@kromatv/client/diagnostics';
import type { RemoteKey, Television } from '../apps/app';
import { type Owner, readScreen, screens } from '../server/owner';
import { tryUpTo, until } from './patience';
import { filmSecondOf, type Stop, stopsOf, textsOf } from './screen';

const MOST_PRESSES = 24;
const SETTLE_MS = 400;
const SLOW_SETTLE_MS = 1200;
const LOOK_MS = 15_000;
const RAW_LETTERS = 4000;
const NOWHERE: ScreenBox = { x: 0, y: 0, width: 0, height: 0 };
const WAKE: RemoteKey = 'Up';

/** A control by its label, or by anything else a stop says of itself. */
export type Wanted = RegExp | ((stop: Stop) => boolean);

function apart(from: ScreenBox, to: ScreenBox): boolean {
  return to.y >= from.y + from.height || to.y + to.height <= from.y;
}

function towards(from: ScreenBox, to: ScreenBox): RemoteKey {
  if (apart(from, to)) {
    return to.y > from.y ? 'Down' : 'Up';
  }
  return to.x + to.width / 2 > from.x + from.width / 2 ? 'Right' : 'Left';
}

function isIt(stop: Stop, wanted: Wanted): boolean {
  return typeof wanted === 'function' ? wanted(stop) : wanted.test(stop.label);
}

function nearest(stops: readonly Stop[], wanted: Wanted, from: ScreenBox): Stop | undefined {
  const far = ({ box }: Stop) => Math.abs(box.y - from.y) * 3 + Math.abs(box.x - from.x);
  return stops.filter((stop) => isIt(stop, wanted)).sort((a, b) => far(a) - far(b))[0];
}

function labels(stops: readonly Stop[]): string {
  return stops
    .map(({ label, focused }) => (focused ? `[${label}]` : label))
    .join(' | ')
    .slice(0, 400);
}

/** The remote of a television signed in to the server of `owner`, in the hand of a person who looks
 * at the screen and moves until the frame is where they want. */
export class Remote {
  constructor(
    private readonly tv: Television,
    private readonly owner: Owner,
  ) {}

  async stops(): Promise<Stop[]> {
    return stopsOf(await this.screen());
  }

  /** The second of the film the player says it is at, when one is open. */
  async filmSecond(): Promise<number | undefined> {
    return filmSecondOf(await this.screen());
  }

  async texts(): Promise<string[]> {
    const now = await this.screen();
    const all = textsOf(now);
    return all.length === 0 ? [JSON.stringify(now).slice(0, RAW_LETTERS)] : all;
  }

  /** Waits until a text or a button on screen matches, and gives it whole. */
  see(words: RegExp, longestMs = LOOK_MS): Promise<string> {
    return until(`"${words.source}"`, longestMs, async () => {
      const now = await this.screen();
      const all = [...textsOf(now), ...stopsOf(now).map(({ label }) => label)];
      return all.find((text) => words.test(text));
    });
  }

  /** Moves the frame onto what is wanted, one press at a time. */
  async goTo(wanted: Wanted): Promise<void> {
    if (!(await tryUpTo(MOST_PRESSES, () => this.step(wanted)))) {
      const among = labels(await this.stops());
      throw new Error(`the remote never reached ${String(wanted)} among ${among}`);
    }
  }

  /** `goTo`, then OK. */
  async choose(wanted: Wanted): Promise<void> {
    await this.goTo(wanted);
    await setTimeout(SETTLE_MS);
    await this.press('Enter');
  }

  async press(key: RemoteKey): Promise<void> {
    await this.tv.press(key);
    await setTimeout(this.tv.isSlow === true ? SLOW_SETTLE_MS : SETTLE_MS);
  }

  private async screen(): Promise<Screen> {
    await this.tv.agree?.();
    const mine = await until('the app in the list of screens', LOOK_MS, async () =>
      (await screens(this.owner)).at(0),
    );
    return readScreen(this.owner, mine.id);
  }

  private async step(wanted: Wanted): Promise<boolean> {
    const all = await this.stops();
    const from = all.find(({ focused }) => focused);
    const to = nearest(all, wanted, from?.box ?? NOWHERE);
    if (to?.focused === true) {
      return true;
    }
    if (from === undefined) {
      await this.press(WAKE);
    } else if (to === undefined) {
      await setTimeout(SETTLE_MS);
    } else {
      await this.press(towards(from.box, to.box));
    }
    return false;
  }
}
