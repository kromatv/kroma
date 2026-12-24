import { CUSHION_SEC } from '@kromatv/core';
import { expect, it, vi } from 'vitest';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { startSooner } from '#web/features/playback/engine/start-sooner';

function fakePlayer() {
  let buffering = true;
  const heard = new Set<() => void>();
  const goals: unknown[] = [];
  return {
    goals,
    becomes: (state: 'playing' | 'waiting') => {
      buffering = state === 'waiting';
      heard.forEach((listener) => listener());
    },
    configure: (config: Record<string, unknown>) => goals.push(config.streaming) > 0,
    isBuffering: () => buffering,
    addEventListener: (_type: 'buffering', listener: () => void) => heard.add(listener),
  };
}

const settled = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

it('lets the film start on what is in once that is enough', async () => {
  const player = fakePlayer();
  const { promise: startable, answer: enough } = pendingAnswer<void>();
  startSooner(player, startable, () => false);
  await settled();
  expect(player.goals).toEqual([]);

  enough();
  await settled();

  expect(player.goals).toEqual([{ rebufferingGoal: 0.25 }]);
});

it('asks for the whole cushion again once the film plays', async () => {
  const player = fakePlayer();
  startSooner(player, Promise.resolve(), () => false);
  await settled();

  player.becomes('playing');
  player.becomes('waiting');

  expect(player.goals.slice(1)).toEqual([{ rebufferingGoal: CUSHION_SEC }]);
});

it('leaves the cushion as it is where the film never came', async () => {
  const player = fakePlayer();

  startSooner(player, Promise.reject(new Error('cut short')), () => false);
  await settled();

  expect(player.goals).toEqual([]);
});

it('leaves a player alone that has been taken off', async () => {
  const player = fakePlayer();
  const stale = vi.fn(() => true);

  startSooner(player, Promise.resolve(), stale);
  await settled();
  player.becomes('playing');

  expect(player.goals).toEqual([]);
});
