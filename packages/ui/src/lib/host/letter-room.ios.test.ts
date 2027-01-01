import { expect, it } from 'vitest';
import { letterRoom } from './letter-room.ios';

it('gives the accent of a letter a quarter of its size, and the title does not move', () => {
  const room = letterRoom([{ fontSize: 66 }, { marginTop: 14 }]);

  expect(room).toEqual({ marginTop: -4, paddingTop: 18 });
});

it('gives none to a text that says no size', () => {
  expect(letterRoom(null)).toEqual({ marginTop: 0, paddingTop: 0 });
});
