import { expect, it } from 'vitest';
import { letterRoom } from './letter-room.ios';

it('gives the foot of a letter a tenth of its size, and nothing under the title moves', () => {
  const room = letterRoom([{ fontSize: 66 }, { marginBottom: 14 }]);

  expect(room).toEqual({ marginBottom: 7, paddingBottom: 7 });
});

it('gives none to a text that says no size', () => {
  expect(letterRoom(null)).toEqual({ marginBottom: 0, paddingBottom: 0 });
});
