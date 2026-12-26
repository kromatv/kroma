// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { prefetchImage } from './prefetch-image';
import { usePrefetchAhead } from './use-prefetch-ahead.hook';

vi.mock('./prefetch-image', () => ({ prefetchImage: vi.fn(async () => true) }));

const URIS = ['/a.webp', null, 'javascript:alert(1)', '/b.webp'];

it('warms what is safe to draw, in order, once the device is idle', () => {
  const idle = vi.fn((run: () => void) => run());
  vi.stubGlobal('requestIdleCallback', idle);

  renderHook(() => usePrefetchAhead(URIS));

  expect(vi.mocked(prefetchImage).mock.calls).toEqual([['/a.webp'], ['/b.webp']]);
  expect(idle).toHaveBeenCalledWith(expect.any(Function), { timeout: 250 });
});
