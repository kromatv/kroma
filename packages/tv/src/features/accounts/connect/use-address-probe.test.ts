// @vitest-environment jsdom

import type { ResolvedOrigin } from '@kromatv/core';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAddressProbe } from './use-address-probe.hook';

const NAS: ResolvedOrigin = { url: 'http://nas:4040', secure: false };
const SILENT = { probing: false, answer: null };
const TYPING_PAUSE_MS = 700;

const resolveServerOrigin = vi.hoisted(() => vi.fn<() => Promise<ResolvedOrigin | null>>());

vi.mock('@kromatv/core', () => ({ resolveServerOrigin }));

const after = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const answerAfter = (ms: number) => () =>
  new Promise<ResolvedOrigin>((resolve) => {
    setTimeout(() => resolve(NAS), ms);
  });

const typing = (value: string) =>
  renderHook((typed: string) => useAddressProbe(typed), { initialProps: value });

beforeEach(() => {
  vi.useFakeTimers();
  resolveServerOrigin.mockResolvedValue(NAS);
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('useAddressProbe', () => {
  it('asks the address without the spaces around it', async () => {
    const { result } = typing(' nas ');

    await after(TYPING_PAUSE_MS);

    expect(resolveServerOrigin).toHaveBeenCalledExactlyOnceWith('nas');
    expect(result.current.reading).toEqual({
      probing: false,
      answer: { address: 'nas', origin: NAS },
    });
  });

  it('asks nothing for spaces alone', async () => {
    const { result } = typing('  ');

    await after(TYPING_PAUSE_MS);

    expect(resolveServerOrigin).not.toHaveBeenCalled();
    expect(result.current.reading).toEqual(SILENT);
  });

  it('asks only for the address the typing stopped on', async () => {
    const { rerender } = typing('n');
    await after(TYPING_PAUSE_MS - 1);

    rerender('nas');
    await after(TYPING_PAUSE_MS);

    expect(resolveServerOrigin).toHaveBeenCalledExactlyOnceWith('nas');
  });

  it('ignores the answer of an address that has changed since', async () => {
    resolveServerOrigin.mockImplementationOnce(answerAfter(1000));
    const { result, rerender } = typing('nas');
    await after(TYPING_PAUSE_MS);

    rerender('nas2');
    await after(TYPING_PAUSE_MS - 1);
    await after(301);

    expect(result.current.reading.answer?.address).toBe('nas2');
  });

  it('keeps checking while the address changes, and stops when it is cleared', async () => {
    resolveServerOrigin.mockImplementation(answerAfter(60_000));
    const { result, rerender } = typing('nas');
    await after(TYPING_PAUSE_MS);

    rerender('nas2');
    const meanwhile = result.current.reading;
    rerender(' ');

    expect(meanwhile).toEqual({ probing: true, answer: null });
    expect(result.current.reading).toEqual(SILENT);
  });

  it('resolves with the answer it already has', async () => {
    const { result } = typing('nas');
    await after(TYPING_PAUSE_MS);

    const origin = await act(() => result.current.resolve());

    expect(origin).toEqual(NAS);
    expect(resolveServerOrigin).toHaveBeenCalledOnce();
  });

  it('asks at once to resolve an address it has not asked yet', async () => {
    resolveServerOrigin.mockResolvedValue(null);
    const { result } = typing(' nas ');

    const origin = await act(() => result.current.resolve());

    expect(origin).toBeNull();
    expect(resolveServerOrigin).toHaveBeenCalledExactlyOnceWith('nas');
    expect(result.current.reading).toEqual({
      probing: false,
      answer: { address: 'nas', origin: null },
    });
  });
});
