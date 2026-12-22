// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePinAttempt } from './use-pin-attempt.hook';

const attempt = (onSubmit: (pin: string) => Promise<undefined>) =>
  renderHook(() => usePinAttempt({ onSubmit, wrongKey: 'auth.pinIncorrect' }));

afterEach(() => {
  vi.useRealTimers();
});

describe('usePinAttempt', () => {
  it('sends no second PIN while the first is being verified', async () => {
    const onSubmit = vi.fn(() => new Promise<undefined>(() => undefined));
    const { result } = attempt(onSubmit);
    act(() => void result.current.submit('1234'));

    await act(() => result.current.submit('5678'));

    expect(result.current.busy).toBe(true);
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('1234');
  });

  it('counts the PINs refused, and only those', async () => {
    const onSubmit = vi.fn(() => Promise.resolve(undefined));
    const { result } = attempt(onSubmit);
    await act(() => result.current.submit('1234'));
    const accepted = result.current.refusals;
    onSubmit.mockRejectedValue(new Error('no'));

    await act(() => result.current.submit('1234'));
    await act(() => result.current.submit('1234'));

    expect(accepted).toBe(0);
    expect(result.current.refusals).toBe(2);
    expect(result.current.error).toBe('auth.pinIncorrect');
  });

  it('takes nothing until the last second the server asked to wait is over', async () => {
    vi.useFakeTimers();
    const onSubmit = vi.fn(() =>
      Promise.reject(new KromaApiError(429, 'locked', { retryAfter: 1 })),
    );
    const { result } = attempt(onSubmit);
    await act(() => result.current.submit('1234'));

    await act(() => result.current.submit('5678'));
    act(() => result.current.edit(() => '5'));

    expect(result.current.waitSeconds).toBe(1);
    expect(result.current.digits).toBe('');
    expect(onSubmit).toHaveBeenCalledOnce();
  });

  it('stops counting once the wait is over', async () => {
    vi.useFakeTimers();
    const onSubmit = vi.fn(() =>
      Promise.reject(new KromaApiError(429, 'locked', { retryAfter: 1 })),
    );
    const { result } = attempt(onSubmit);
    await act(() => result.current.submit('1234'));
    await act(() => vi.advanceTimersByTimeAsync(1000));

    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(result.current.waitSeconds).toBe(0);
  });
});
