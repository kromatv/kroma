// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { deferred } from './deferred.fixture';
import { usePull } from './pull.hook';

it('spins from the pull until the screen is read again', async () => {
  const answer = deferred();
  const ask = vi.fn(() => answer.promise);
  const { result } = renderHook(() => usePull(ask));
  const atRest = result.current.refreshing;

  act(() => result.current.onRefresh());
  const pulled = result.current.refreshing;
  await act(async () => answer.resolve());

  expect(ask).toHaveBeenCalledOnce();
  expect([atRest, pulled, result.current.refreshing]).toEqual([false, true, false]);
});
