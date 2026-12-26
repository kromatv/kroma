import { expect, it } from 'vitest';
import { remoteMove } from './slider-keys';

it('reads a direction of the remote as the arrow it stands for, and no other press', () => {
  const axis = { orientation: 'horizontal', direction: 'rtl' } as const;

  const moves = (['left', 'right', 'up', 'enter'] as const).map((at) => remoteMove(at, axis));

  expect(moves).toEqual([{ steps: 1 }, { steps: -1 }, null, null]);
});
