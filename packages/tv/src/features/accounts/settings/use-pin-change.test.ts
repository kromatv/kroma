// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { usePinChange } from './use-pin-change.hook';

const updateUser = vi.hoisted(() => vi.fn());

vi.mock('#tv/shared/providers/auth', () => ({ useAuth: () => ({ updateUser }) }));
vi.mock('#tv/shared/providers/connection', () => ({ useConnection: () => ({ client: null }) }));

it('changes nothing while no server is connected', async () => {
  const { result } = renderHook(() => usePinChange());

  const refused = await act(() =>
    result.current.submit({ kind: 'confirm', first: '1234' }, '1234'),
  );

  expect(refused).toBeUndefined();
  expect(updateUser).not.toHaveBeenCalled();
  expect(result.current.step).toEqual({ kind: 'menu', done: false });
});
