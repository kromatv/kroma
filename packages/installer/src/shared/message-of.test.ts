import { expect, it } from 'vitest';
import { messageOf } from './message-of';

it.each([
  ['the message of an error', new Error('sdb refused'), 'sdb refused'],
  ['anything else as it reads', 'no device', 'no device'],
])('gives %s', (_, thrown, said) => {
  expect(messageOf(thrown)).toBe(said);
});
