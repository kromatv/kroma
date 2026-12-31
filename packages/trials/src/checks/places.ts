import type { Place, Thing } from '../apps/phone';
import type { Layout } from '../viewers/viewer';

const BUTTONS =
  /^((Pause|Resume) the slideshow|Play|Resume|More info, .*|(Add to|Remove from) my list)$/;
const FEWEST = 3;

function isWhole({ x, width }: Place, screen: Place): boolean {
  return x >= screen.x - 1 && x + width <= screen.x + screen.width + 1;
}

function overlap(one: Place, two: Place): boolean {
  const across = Math.min(one.x + one.width, two.x + two.width) - Math.max(one.x, two.x);
  const down = Math.min(one.y + one.height, two.y + two.height) - Math.max(one.y, two.y);
  return across > 1 && down > 1;
}

function where({ name, place }: Thing): string {
  return `${name} (${Math.round(place.x)} to ${Math.round(place.x + place.width)})`;
}

function firstOfEach(things: readonly Thing[]): Thing[] {
  return things.filter(({ name }, at) => things.findIndex((other) => other.name === name) === at);
}

/** What is wrong with the buttons of the slideshow of the home: one the window cuts, one over
 * another, or too few of them. */
export function outOfPlace({ screen, things }: Layout): string[] {
  const buttons = firstOfEach(things.filter(({ name }) => BUTTONS.test(name)));
  const cut = buttons.filter(({ place }) => !isWhole(place, screen));
  const over = buttons.flatMap((one, at) =>
    buttons
      .slice(at + 1)
      .flatMap((two) =>
        overlap(one.place, two.place) ? [`${where(one)} and ${where(two)} overlap`] : [],
      ),
  );
  const few = buttons.length < FEWEST ? [`only ${buttons.map(where).join(', ')}`] : [];
  return [
    ...cut.map((one) => `${where(one)} is cut by a window of ${screen.width}`),
    ...over,
    ...few,
  ];
}
