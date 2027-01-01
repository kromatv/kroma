import { expect, it } from 'vitest';
import { letterRoom } from './letter-room.ios';

it('gives the dot of a letter a tenth of its size, and the title does not move', () => {
  const room = letterRoom([{ fontSize: 66 }, { marginTop: 14 }]);

  expect(room).toEqual({ marginTop: 7, paddingTop: 7 });
});

it('gives none to a text that says no size', () => {
  expect(letterRoom(null)).toEqual({ marginTop: 0, paddingTop: 0 });
});
