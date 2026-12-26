// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { limitsFor } from './resizable-layout';
import { useMoves } from './resizable-moves.hook';

function moves(available: number) {
  const commit = vi.fn();
  const frame = {
    available,
    limits: limitsFor([{}, {}], available),
    opened: [50, 50],
    layout: [40, 60],
  };
  return { commit, ...renderHook(() => useMoves(frame, commit)).result.current };
}

it('ignores a drag in a group that has not been measured', () => {
  const { drag, commit } = moves(0);

  drag(0, 100, true);

  expect(commit).not.toHaveBeenCalled();
});

it('measures a drag it saw no start of from the layout last drawn', () => {
  const { drag, commit } = moves(1000);

  drag(0, 100, true);

  expect(commit).toHaveBeenCalledWith([50, 50], 'commit');
});
