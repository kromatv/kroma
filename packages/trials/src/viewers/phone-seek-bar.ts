import type { Place, Thing } from '../apps/phone';

const PLAYED_OF_ALL = /^[\d:]+ \/ [\d:]+$/;
const TIME = /^(\d+:)?\d?\d:\d\d$/;
const FULLSCREEN = /^Fullscreen$/;
// Shares of a button of 44 points and of a line of text, from the sizes the app draws the bar at.
const ABOVE_BUTTON = 6 / 44;
const ABOVE_TIMES = 1.3;

function placeOf(things: readonly Thing[], name: RegExp): Place | undefined {
  return things.find((thing) => name.test(thing.name))?.place;
}

// Upright, the bar lies over a line that holds the time and the fullscreen button.
function upright(things: readonly Thing[]): Place | undefined {
  const times = placeOf(things, PLAYED_OF_ALL);
  const button = placeOf(things, FULLSCREEN);
  const [screen] = things;
  if (times === undefined || button === undefined || screen === undefined) {
    return undefined;
  }
  const { x } = times;
  const y = button.y - button.height * ABOVE_BUTTON;
  return { x, y, width: screen.place.width - 2 * x, height: 0 };
}

// Over the whole screen, it lies over the time played and the time of the whole film.
function onItsSide(things: readonly Thing[]): Place | undefined {
  const times = things.filter(({ name }) => TIME.test(name)).map(({ place }) => place);
  const all = times.at(-1);
  const played = times.find(({ x, y }) => y === all?.y && x < all.x);
  if (all === undefined || played === undefined) {
    return undefined;
  }
  const y = played.y - played.height * ABOVE_TIMES;
  return { x: played.x, y, width: all.x + all.width - played.x, height: 0 };
}

/** Where the seek bar of the phone app lies. It has no name, so the times beside it tell. */
export function seekBarIn(things: readonly Thing[]): Place | undefined {
  return upright(things) ?? onItsSide(things);
}
