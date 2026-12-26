// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitProvider } from '#ui/configure';
import { useCopy } from './use-copy.hook';

function withClipboard(writeText: (text: string) => Promise<void>) {
  const write = vi.fn(writeText);
  Object.defineProperty(window.navigator, 'clipboard', {
    value: { writeText: write },
    configurable: true,
  });
  return write;
}

function withoutClipboard() {
  Object.defineProperty(window.navigator, 'clipboard', {
    value: undefined,
    configurable: true,
  });
}

function copyingWith(copyText: (text: string) => Promise<boolean>) {
  const config = { copyText };
  return ({ children }: { children: ReactNode }) =>
    createElement(KitProvider, { config }, children);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  withoutClipboard();
});

const Asked = () => String(useCopy().available);

describe('useCopy', () => {
  it('reports the platform has no clipboard, so the control renders nothing at all', () => {
    withoutClipboard();
    const { result } = renderHook(useCopy);
    expect(result.current.available).toBe(false);
  });

  it('is available in a prerendered page, which has no clipboard to ask yet', () => {
    expect(renderToString(createElement(Asked))).toBe('true');
  });

  it('writes the text and confirms, then goes back to resting on its own', async () => {
    const writeText = withClipboard(async () => undefined);
    const { result } = renderHook(useCopy);
    expect(result.current.available).toBe(true);

    await act(async () => {
      result.current.copy('npm i @kromatv/ui');
    });
    expect(writeText).toHaveBeenCalledWith('npm i @kromatv/ui');
    expect(result.current.state).toBe('copied');

    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(result.current.state).toBe('idle');
  });

  it('says so when the platform refuses the write, rather than looking like a no-op', async () => {
    withClipboard(async () => {
      throw new Error('NotAllowedError');
    });
    const { result } = renderHook(useCopy);
    await act(async () => {
      result.current.copy('text');
    });
    expect(result.current.state).toBe('failed');
  });

  it("copies with the app's own way where the page has no clipboard", async () => {
    withoutClipboard();
    const copyText = vi.fn(() => Promise.resolve(true));
    const { result } = renderHook(useCopy, { wrapper: copyingWith(copyText) });

    await act(async () => {
      result.current.copy('http://kroma.local:4040');
    });

    expect(result.current.available).toBe(true);
    expect(copyText).toHaveBeenCalledWith('http://kroma.local:4040');
    expect(result.current.state).toBe('copied');
  });

  it("says so when the app's own way did not copy", async () => {
    const { result } = renderHook(useCopy, {
      wrapper: copyingWith(() => Promise.resolve(false)),
    });

    await act(async () => {
      result.current.copy('text');
    });

    expect(result.current.state).toBe('failed');
  });

  it('does not block a second copy behind the first tick', async () => {
    withClipboard(async () => undefined);
    const { result } = renderHook(useCopy);
    await act(async () => {
      result.current.copy('one');
    });
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    await act(async () => {
      result.current.copy('two');
    });
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(result.current.state).toBe('copied');
  });

  it('does nothing at all for empty text or with no clipboard', async () => {
    const writeText = withClipboard(async () => undefined);
    const { result } = renderHook(useCopy);
    await act(async () => {
      result.current.copy(undefined);
      result.current.copy('');
    });
    expect(writeText).not.toHaveBeenCalled();
    expect(result.current.state).toBe('idle');

    withoutClipboard();
    const offline = renderHook(useCopy);
    await act(async () => {
      offline.result.current.copy('text');
    });
    expect(offline.result.current.state).toBe('idle');
  });

  it('drops its pending tick on unmount rather than setting state on a dead hook', async () => {
    withClipboard(async () => undefined);
    const view = renderHook(useCopy);
    await act(async () => {
      view.result.current.copy('text');
    });
    view.unmount();
    expect(() =>
      act(() => {
        vi.advanceTimersByTime(5000);
      }),
    ).not.toThrow();
  });
});
