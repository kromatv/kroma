import { expect, it } from 'vitest';
import type { Thing } from '../apps/phone';
import { outOfPlace } from './places';

const WINDOW = { x: 0, y: 0, width: 400, height: 800 };

function button(name: string, x: number, width = 100): Thing {
  return { name, place: { x, y: 700, width, height: 40 } };
}

const PLAY = button('Play', 0);
const LIST = button('Add to my list', 110);

it('finds nothing wrong with buttons side by side in the window', () => {
  const things = [PLAY, LIST, button('Pause the slideshow', 220), button('Settings', 0)];

  expect(outOfPlace({ screen: WINDOW, things })).toEqual([]);
});

it('names a button the window cuts', () => {
  const things = [PLAY, LIST, button('Pause the slideshow', 350)];

  expect(outOfPlace({ screen: WINDOW, things })).toEqual([
    'Pause the slideshow (350 to 450) is cut by a window of 400',
  ]);
});

it('names two buttons drawn over each other', () => {
  const things = [PLAY, LIST, button('Resume the slideshow', 180)];

  expect(outOfPlace({ screen: WINDOW, things })).toEqual([
    'Add to my list (110 to 210) and Resume the slideshow (180 to 280) overlap',
  ]);
});

it('says when buttons are missing, counting the slide that leaves and the one that comes once', () => {
  const things = [PLAY, button('Play', 200)];

  expect(outOfPlace({ screen: WINDOW, things })).toEqual(['only Play (0 to 100)']);
});
