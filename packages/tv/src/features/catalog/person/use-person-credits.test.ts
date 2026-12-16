// @vitest-environment jsdom

import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

const H = vi.hoisted(() => {
  const people = vi.fn(async (_name: string) => ({ results: [] as unknown[] }));
  return { people, client: { media: { people } } };
});
vi.mock('#tv/shared/navigation/router', () => ({ useClient: () => H.client }));

import { usePersonCredits } from './use-person-credits.hook';

const DUNE = { type: 'movie', item: { id: 'm1', title: 'Dune' } };

const pending = () => new Promise<never>(() => undefined);

type Answer = (value: { results: unknown[] }) => void;

const ignore: Answer = () => undefined;

function later() {
  const handle: { answer: Answer } = { answer: ignore };
  const promise = new Promise<{ results: unknown[] }>((resolve) => {
    handle.answer = resolve;
  });
  return { promise, handle };
}

beforeEach(() => {
  vi.clearAllMocks();
});

it('is nothing until the server answers', () => {
  H.people.mockReturnValue(pending());

  const { result } = renderHook(() => usePersonCredits('Denis Villeneuve'));

  expect(result.current.titles).toBeNull();
  expect(result.current.failed).toBe(false);
});

it('is the filmography the server ranks for that name', async () => {
  H.people.mockResolvedValue({ results: [DUNE] });

  const { result } = renderHook(() => usePersonCredits('Denis Villeneuve'));

  await waitFor(() => expect(result.current.titles).toEqual([DUNE]));
  expect(H.people).toHaveBeenCalledWith('Denis Villeneuve');
});

it('tells a failed lookup apart from a person with no titles', async () => {
  H.people.mockRejectedValue(new Error('offline'));

  const { result } = renderHook(() => usePersonCredits('Denis Villeneuve'));

  await waitFor(() => expect(result.current.failed).toBe(true));
  expect(result.current.titles).toBeNull();
});

it('asks again on retry, keeping the failure on screen until the answer', async () => {
  H.people.mockRejectedValue(new Error('offline'));
  const { result } = renderHook(() => usePersonCredits('Denis Villeneuve'));
  await waitFor(() => expect(result.current.failed).toBe(true));

  const next = later();
  H.people.mockReturnValue(next.promise);

  act(() => result.current.retry());
  const during = { failed: result.current.failed, retrying: result.current.retrying };
  act(() => next.handle.answer({ results: [DUNE] }));

  expect(during).toEqual({ failed: true, retrying: true });
  await waitFor(() => expect(result.current.titles).toEqual([DUNE]));
  expect(result.current.failed).toBe(false);
  expect(H.people).toHaveBeenCalledTimes(2);
});

it('forgets the previous filmography the moment the name changes', async () => {
  H.people.mockResolvedValue({ results: [DUNE] });
  const { result, rerender } = renderHook(({ name }) => usePersonCredits(name), {
    initialProps: { name: 'Denis Villeneuve' },
  });
  await waitFor(() => expect(result.current.titles).toEqual([DUNE]));

  H.people.mockReturnValue(pending());

  rerender({ name: 'Greta Gerwig' });

  expect(result.current.titles).toBeNull();
});
