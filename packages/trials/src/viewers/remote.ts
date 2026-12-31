import { setTimeout } from 'node:timers/promises';
import type { ScreenBox } from '@kromatv/client/diagnostics';
import type { RemoteKey, Television } from '../apps/app';
import { type Owner, readScreen, screens } from '../server/owner';
import { until } from './patience';
import { type Stop, stopsOf, textsOf } from './screen';

const MOST_PRESSES = 24;
const SETTLE_MS = 400;
const LOOK_MS = 15_000;
const NOWHERE: ScreenBox = { x: 0, y: 0, width: 0, height: 0 };
const WAKE: RemoteKey = 'Up';

/** A control by its label, or by anything else a stop says of itself. */
export type Wanted = RegExp | ((stop: Stop) => boolean);

/** A person on the sofa: they look at the screen, and move until the frame is where they want. */
export interface Remote {
  readonly tv: Television;
  readonly stops: () => Promise<Stop[]>;
  readonly texts: () => Promise<string[]>;
  /** Waits until a text or a button on screen matches, and gives it whole. */
  readonly see: (words: RegExp, longestMs?: number) => Promise<string>;
  /** Moves the frame onto what is wanted, one press at a time. */
  readonly goTo: (wanted: Wanted) => Promise<void>;
  /** `goTo`, then OK. */
  readonly choose: (wanted: Wanted) => Promise<void>;
  readonly back: () => Promise<void>;
}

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

/** Holds the remote of `tv`, signed in to the server of `owner` under the screen name it said hello with. */
export function remoteOf(tv: Television, owner: Owner): Remote {
  const screen = async () => {
    const [mine] = await until('the app in the list of screens', LOOK_MS, async () => {
      const all = await screens(owner);
      return all.length === 0 ? undefined : all;
    });
    return readScreen(owner, mine?.id ?? '');
  };
  const stops = async () => stopsOf(await screen());
  const texts = async () => {
    const now = await screen();
    const all = textsOf(now);
    return all.length === 0 ? [JSON.stringify(now).slice(0, 4000)] : all;
  };

  const see = async (words: RegExp, longestMs = LOOK_MS) =>
    until(`"${words.source}"`, longestMs, async () => {
      const now = await screen();
      const all = [...textsOf(now), ...stopsOf(now).map(({ label }) => label)];
      return all.find((text) => words.test(text));
    });

  const step = async (wanted: Wanted): Promise<boolean> => {
    const all = await stops();
    const from = all.find(({ focused }) => focused);
    const to = nearest(all, wanted, from?.box ?? NOWHERE);
    if (to?.focused === true) {
      return true;
    }
    if (from === undefined) {
      await tv.press(WAKE);
    } else if (to !== undefined) {
      await tv.press(towards(from.box, to.box));
    }
    await setTimeout(SETTLE_MS);
    return false;
  };

  const goTo = async (wanted: Wanted) => {
    for (let pressed = 0; pressed < MOST_PRESSES; pressed += 1) {
      if (await step(wanted)) {
        return;
      }
    }
    throw new Error(`the remote never reached ${String(wanted)} among ${labels(await stops())}`);
  };

  return {
    tv,
    stops,
    texts,
    see,
    goTo,
    choose: async (wanted) => {
      await goTo(wanted);
      await setTimeout(SETTLE_MS);
      await tv.press('Enter');
      await setTimeout(SETTLE_MS);
    },
    back: async () => {
      await tv.press('Back');
      await setTimeout(SETTLE_MS);
    },
  };
}
