// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { fakeClient } from '@kromatv/client/test';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { pendingAnswer } from '#tv/features/catalog/pending-answer.fixture';
import { type Ask, useAnswer } from '#tv/features/catalog/use-answer.hook';
import { TvClientProvider } from '#tv/shared/navigation/router';

const HOME = fakeClient({});
const CABIN = fakeClient({});

const echo = (_client: KromaClient, key: string) => Promise.resolve(`about ${key}`);

async function read(ask: Ask<string, string>) {
  const server = { client: HOME };
  const view = renderHook(({ key }) => useAnswer(ask, key), {
    initialProps: { key: 'silo' },
    wrapper: ({ children }: { children: ReactNode }) => (
      <TvClientProvider client={server.client}>{children}</TvClientProvider>
    ),
  });
  await act(async () => undefined);
  return { ...view, server };
}

describe('what a screen asks the server', () => {
  it('is what the server says about the key, asked once', async () => {
    const ask = vi.fn(echo);

    const { result, rerender } = await read(ask);
    rerender({ key: 'silo' });

    expect(result.current).toMatchObject({ value: 'about silo', error: null });
    expect(ask).toHaveBeenCalledExactlyOnceWith(HOME, 'silo');
  });

  it('is nothing between two keys, then the answer of the second', async () => {
    const { result, rerender } = await read(echo);

    rerender({ key: 'from' });
    const between = result.current;
    await act(async () => undefined);

    expect(between).toEqual({ value: null, error: null });
    expect(result.current.value).toBe('about from');
  });

  it('is asked again of another server', async () => {
    const ask = vi.fn(echo);
    const { result, rerender, server } = await read(ask);

    server.client = CABIN;
    rerender({ key: 'silo' });
    const between = result.current.value;
    await act(async () => undefined);

    expect(between).toBeNull();
    expect(ask).toHaveBeenLastCalledWith(CABIN, 'silo');
    expect(result.current.value).toBe('about silo');
  });

  it('drops an answer that lands after the one of the next key', async () => {
    const { answer, land } = pendingAnswer<string>();
    const { result, rerender } = await read(vi.fn(echo).mockReturnValueOnce(answer));
    rerender({ key: 'from' });
    await act(async () => undefined);

    await act(async () => land('about silo'));

    expect(result.current.value).toBe('about from');
  });

  it.each([
    ['an error by its message', () => Promise.reject(new Error('gone')), 'gone'],
    ['anything else as text', () => Promise.reject('offline'), 'offline'],
  ])('keeps a refusal: %s', async (_what, ask, said) => {
    const { result } = await read(ask);

    expect(result.current).toMatchObject({ value: null, error: said });
  });
});
