import { expect, it } from 'vitest';
import { thingsSeen } from './apple-driver';

const RECT = { x: 1, y: 2, width: 3, height: 4 };

it('reads a screen from the back to the front, without what is hidden', () => {
  const source = {
    label: 'KROMA',
    rect: RECT,
    children: [
      { label: 'Play', name: 'Play', value: 'on', rect: RECT },
      { label: 'Behind', isVisible: '0', rect: RECT },
      { label: null, placeholderValue: 'Password', isVisible: '1', rect: RECT },
    ],
  };

  expect(thingsSeen(source)).toEqual(
    ['KROMA', 'Play', 'on', 'Password'].map((name) => ({ name, place: RECT })),
  );
});

it('refuses an answer that is no screen', () => {
  expect(() => thingsSeen({ label: 'KROMA' })).toThrow();
});
