import { setTimeout } from 'node:timers/promises';
import type { Phone, Place, Thing } from '../apps/phone';
import { until } from '../viewers/patience';
import type { Viewer } from '../viewers/viewer';
import type { Check } from './check';
import { NEW_HOME, switchTo } from './switches';

const PAUSE = /^Pause the slideshow$/;
const PAUSED = /^Resume the slideshow$/;
const INFO = /^More info, (.+)$/;
const FOR_YOU = /^For you$/;
const LOOK_MS = 60_000;
const TURNS_MS = 5000;
const SETTLES_MS = 1500;
const MOST_DRAGS = 6;
const ROW_TALL = 0.3;
const LEFT = 0.35;
const RIGHT = 0.9;

interface Hand {
  readonly finger: Pick<Phone, 'drag' | 'things'>;
  readonly screen: Place;
}

async function find(hand: Hand, name: RegExp): Promise<Thing | undefined> {
  return (await hand.finger.things()).find((thing) => name.test(thing.name));
}

const placeOf = (hand: Hand, name: RegExp) =>
  until(`"${name.source}" under the finger`, LOOK_MS, async () => (await find(hand, name))?.place);

async function turnTo(hand: Hand, way: 'next' | 'previous'): Promise<string> {
  const before = (await find(hand, INFO))?.name;
  const { y } = await placeOf(hand, INFO);
  const [right, left] = [hand.screen.width * RIGHT, hand.screen.width * LEFT];
  const high = y - hand.screen.height * 0.2;
  const [from, to] = way === 'next' ? [right, left] : [left, right];
  await hand.finger.drag({ x: from, y: high }, { x: to, y: high });
  return until(`the slideshow turned to the ${way} title`, TURNS_MS, async () => {
    const now = (await find(hand, INFO))?.name;
    return now === before ? undefined : now;
  });
}

async function turnBothWays(hand: Hand): Promise<void> {
  const first = (await find(hand, INFO))?.name;
  await turnTo(hand, 'next');
  await setTimeout(SETTLES_MS);
  const again = await turnTo(hand, 'previous');
  if (again !== first) {
    throw new Error(`a swipe there and back leads from ${first} to ${again}`);
  }
}

/** Draws a finger up from a poster until the row of that name is high enough to touch. */
async function pullUp(hand: Hand, most = MOST_DRAGS): Promise<Place> {
  const { width, height } = hand.screen;
  const row = (await find(hand, FOR_YOU))?.place;
  if (row !== undefined && row.y < height * 0.5) {
    return row;
  }
  if (most === 0) {
    throw new Error('a finger that goes up from a poster does not bring the row For you');
  }
  await hand.finger.drag({ x: width / 2, y: height * 0.6 }, { x: width / 2, y: height * 0.3 });
  await setTimeout(SETTLES_MS);
  return pullUp(hand, most - 1);
}

async function postersUnder(hand: Hand, row: Place): Promise<string> {
  const foot = row.y + hand.screen.height * ROW_TALL;
  return (await hand.finger.things())
    .filter(({ place }) => place.y > row.y + row.height && place.y < foot)
    .map(({ name, place }) => `${name} at ${Math.round(place.x)}`)
    .join(', ');
}

async function turnForYou(hand: Hand): Promise<void> {
  const row = await pullUp(hand);
  const { width, height } = hand.screen;
  const high = row.y + height * (ROW_TALL / 2);
  const before = await postersUnder(hand, row);
  await hand.finger.drag({ x: width * RIGHT, y: high }, { x: width * LEFT, y: high });
  await setTimeout(SETTLES_MS);
  if ((await postersUnder(hand, row)) === before) {
    throw new Error(`a swipe on For you moved nothing: ${before}`);
  }
}

/** What a finger does on the new home of a phone. */
export const SWIPES: Check = {
  id: 'swipes',
  suits: ({ finger }) => finger !== undefined,
  run: async (viewer: Viewer) => {
    const { finger } = viewer;
    const layout = await viewer.layout?.();
    if (finger === undefined || layout === undefined) {
      return undefined;
    }
    await switchTo(viewer.house, NEW_HOME, { to: 'everyone' });
    await viewer.app.reopen();
    const hand = { finger, screen: layout.screen };
    await placeOf(hand, PAUSE);
    await viewer.choose(PAUSE);
    await placeOf(hand, PAUSED);
    await turnBothWays(hand);
    await turnForYou(hand);
    await switchTo(viewer.house, NEW_HOME, { to: 'nobody' });
    return undefined;
  },
};
