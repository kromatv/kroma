// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { usePicked } from '#admin/features/monitoring/use-picked.hook';

it('keeps each row once, in the order it was picked, until it is picked again', () => {
  const { result } = renderHook(() => usePicked<string>((row) => row));
  const picked = () => [...result.current.picked.values()];

  act(() => result.current.toggle('Dune'));
  act(() => result.current.add(['Arrival', 'Dune']));
  expect(picked()).toEqual(['Dune', 'Arrival']);

  act(() => result.current.toggle('Dune'));
  expect(picked()).toEqual(['Arrival']);

  act(() => result.current.clear());
  expect(picked()).toEqual([]);
});
