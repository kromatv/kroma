import { describe, expect, it } from 'vitest';
import { messageOf } from './message-of';

describe('what a caught error says', () => {
  it.each([
    ['its message', new Error('no space left'), 'no space left'],
    ['the value itself when no error was thrown', 'cancelled', 'cancelled'],
  ])('is %s', (_what, thrown, said) => {
    expect(messageOf(thrown)).toBe(said);
  });
});
