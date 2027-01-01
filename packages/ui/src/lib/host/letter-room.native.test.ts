import { expect, it } from 'vitest';
import { letterRoom } from './letter-room';

it('lets a letter leave the box of its title, which takes no more place', () => {
  expect(letterRoom({ fontSize: 66, marginBottom: 14 })).toEqual({ overflow: 'visible' });
});
