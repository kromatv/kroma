// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useDragGuard } from './drag-guard.hook';

it('listens to nothing but an element of the page', () => {
  const host = { current: { addEventListener: vi.fn() } };

  renderHook(() => useDragGuard(host));

  expect(host.current.addEventListener).not.toHaveBeenCalled();
});
