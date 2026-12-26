import { expect, it } from 'vitest';
import { messageOf } from './message-of';

it('is the message of an error, and anything else that was thrown as text', () => {
  expect([new Error('cargo build failed'), 'nothing like an Error'].map(messageOf)).toEqual([
    'cargo build failed',
    'nothing like an Error',
  ]);
});
