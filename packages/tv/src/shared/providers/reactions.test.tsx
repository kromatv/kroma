// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { ItemId, ShowId, type SubjectId } from '@kromatv/client/media';
import type { Reaction } from '@kromatv/client/playback';
import { fakeClient } from '@kromatv/client/test';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ReactionsProvider, useReactions } from '#tv/shared/providers/reactions';

const session = vi.hoisted((): { client: KromaClient | null } => ({ client: null }));
const home = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('#tv/shared/providers/auth', () => ({
  useAuth: () => ({ user: { id: 'u1' }, ready: true }),
}));
vi.mock('#tv/shared/providers/connection', () => ({
  useConnection: () => ({ client: session.client }),
}));
vi.mock('#tv/shared/providers/recommend', () => ({
  useRecommend: () => home,
}));

const DUNE = ItemId.parse('m1');
const SILO = ShowId.parse('s1');

let held: { id: SubjectId; reaction: Reaction }[] = [];
const playback = {
  reactions: vi.fn(async () => held),
  react: vi.fn(async (_id: SubjectId, _reaction: Reaction) => undefined),
  unreact: vi.fn(async (_id: SubjectId) => undefined),
};

async function mount() {
  const { result } = renderHook(() => useReactions(), { wrapper: ReactionsProvider });
  await waitFor(() => expect(playback.reactions).toHaveBeenCalled());
  return result;
}

beforeEach(() => {
  held = [];
  session.client = fakeClient({ playback });
  vi.clearAllMocks();
});

afterEach(cleanup);

it('holds what the viewer said of each title on the server', async () => {
  held = [{ id: SILO, reaction: 'love' }];

  const reactions = await mount();

  await waitFor(() => expect(reactions.current.of(SILO)).toBe('love'));
  expect(reactions.current.of(DUNE)).toBeNull();
});

it('says a reaction on the server, then asks the home for its rows again', async () => {
  const reactions = await mount();

  act(() => reactions.current.set(DUNE, 'not-for-me'));

  expect(reactions.current.of(DUNE)).toBe('not-for-me');
  expect(playback.react).toHaveBeenCalledWith(DUNE, 'not-for-me');
  await waitFor(() => expect(home.refresh).toHaveBeenCalledOnce());
});

it('takes a reaction back on the server when told none', async () => {
  held = [{ id: DUNE, reaction: 'like' }];
  const reactions = await mount();
  await waitFor(() => expect(reactions.current.of(DUNE)).toBe('like'));

  act(() => reactions.current.set(DUNE, null));

  expect(reactions.current.of(DUNE)).toBeNull();
  expect(playback.unreact).toHaveBeenCalledWith(DUNE);
});

it('puts the reaction it held back when the server refuses the new one', async () => {
  held = [{ id: DUNE, reaction: 'like' }];
  playback.react.mockRejectedValueOnce(new Error('offline'));
  const reactions = await mount();
  await waitFor(() => expect(reactions.current.of(DUNE)).toBe('like'));

  act(() => reactions.current.set(DUNE, 'love'));

  await waitFor(() => expect(reactions.current.of(DUNE)).toBe('like'));
  expect(home.refresh).not.toHaveBeenCalled();
});

it('changes nothing with no server to tell', () => {
  session.client = null;
  const { result } = renderHook(() => useReactions(), { wrapper: ReactionsProvider });

  act(() => result.current.set(DUNE, 'like'));

  expect(result.current.of(DUNE)).toBeNull();
  expect(playback.react).not.toHaveBeenCalled();
});

it('cannot be read outside its provider', () => {
  expect(() => renderHook(() => useReactions())).toThrow(
    'useReactions() must be used inside <ReactionsProvider>',
  );
});
