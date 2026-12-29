// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import { type ImageBackend, reactNativeImage } from './image-backend.hook';
import { isImageReady, markImageReady, resetImageReady } from './image-ready';
import { prefetchImage } from './prefetch-image';
import { usePrefetchAtRest } from './use-prefetch-at-rest.hook';

vi.mock('./prefetch-image', () => ({ prefetchImage: vi.fn(async () => true) }));

const REST_MS = 250;

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function atRest() {
  const { result, unmount } = renderHook(() => usePrefetchAtRest(REST_MS));
  return { ask: result.current, leave: unmount };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(prefetchImage).mockClear().mockResolvedValue(true);
  resetImageReady();
});

describe('usePrefetchAtRest', () => {
  it('fetches only the picture the viewer stops on', async () => {
    const { ask } = atRest();

    ask('/passed.webp');
    await pass(REST_MS / 2);
    ask('/kept.webp');
    await pass(REST_MS);

    expect(vi.mocked(prefetchImage).mock.calls).toEqual([['/kept.webp']]);
    expect(isImageReady('/kept.webp')).toBe(true);
  });

  it('leaves it to the pictures of the app, where it draws its own', async () => {
    const prefetch = vi.fn(async () => true);
    const image: ImageBackend = { ...reactNativeImage, prefetch };
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(KitProvider, { config: { image } }, children);
    const { result } = renderHook(() => usePrefetchAtRest(REST_MS), { wrapper });

    result.current('/kept.webp');
    await pass(REST_MS);

    expect(prefetch).toHaveBeenCalledWith('/kept.webp');
    expect(prefetchImage).not.toHaveBeenCalled();
  });

  it('asks for nothing when there is no picture, or it is there already', async () => {
    const { ask } = atRest();
    markImageReady('/there.webp');

    ask('/there.webp');
    await pass(REST_MS);
    ask(null);
    await pass(REST_MS);

    expect(prefetchImage).not.toHaveBeenCalled();
  });

  it('forgets the last one asked for once its screen is gone', async () => {
    const { ask, leave } = atRest();
    ask('/late.webp');

    leave();
    await pass(REST_MS);

    expect(prefetchImage).not.toHaveBeenCalled();
  });

  it('does not call ready a picture that did not come', async () => {
    vi.mocked(prefetchImage).mockResolvedValue(false);
    const { ask } = atRest();

    ask('/missing.webp');
    await pass(REST_MS);

    expect(isImageReady('/missing.webp')).toBe(false);
  });
});
