import { expect, it } from 'vitest';
import { untilSignal } from './until-signal';

it('resolves on the first termination signal and stops listening', async () => {
  const before = process.listenerCount('SIGTERM');
  const waiting = untilSignal();

  process.emit('SIGINT');

  await expect(waiting).resolves.toBeUndefined();
  expect(process.listenerCount('SIGTERM')).toBe(before);
});
