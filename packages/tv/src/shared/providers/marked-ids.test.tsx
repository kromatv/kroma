// @vitest-environment jsdom

import type { KromaClient } from '@kromatv/client';
import { ItemId, type SubjectId } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMarkedIds } from '#tv/shared/providers/marked-ids';

const session = vi.hoisted((): { client: KromaClient | null; user: { id: string } | null } => ({
  client: null,
  user: { id: 'u1' },
}));

vi.mock('#tv/shared/providers/auth', () => ({
  useAuth: () => ({ user: session.user, ready: true }),
}));
vi.mock('#tv/shared/providers/connection', () => ({
  useConnection: () => ({ client: session.client }),
}));

const DUNE = ItemId.parse('m1');

let held: SubjectId[] = [];
const load = vi.fn(async () => held);
const mark = vi.fn(async (_client: KromaClient, id: SubjectId) => {
  held = [id, ...held];
});
const unmark = vi.fn(async (_client: KromaClient, id: SubjectId) => {
  held = held.filter((one) => one !== id);
});

const pins = createMarkedIds('Pins', { load, mark, unmark });

function mount() {
  const onChange = vi.fn();
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <pins.Provider onChange={onChange}>{children}</pins.Provider>
  );
  const { result } = renderHook(() => pins.useMarks(), { wrapper });
  return { result, onChange };
}

beforeEach(() => {
  held = [];
  session.client = fakeClient({});
  session.user = { id: 'u1' };
  vi.clearAllMocks();
});

afterEach(cleanup);

describe('the marks a viewer puts on titles', () => {
  it('are the ones the server holds for them', async () => {
    held = [DUNE];

    const { result } = mount();

    await waitFor(() => expect(result.current.has(DUNE)).toBe(true));
  });

  it('are none for a visitor, who is never asked', () => {
    session.user = null;

    const { result } = mount();

    expect(result.current.has(DUNE)).toBe(false);
    expect(load).not.toHaveBeenCalled();
  });

  it('gain a title at once, and say so once the server took it', async () => {
    const { result, onChange } = mount();
    await waitFor(() => expect(load).toHaveBeenCalled());

    act(() => result.current.toggle(DUNE));

    expect(result.current.has(DUNE)).toBe(true);
    expect(mark).toHaveBeenCalledWith(session.client, DUNE);
    await waitFor(() => expect(onChange).toHaveBeenCalledOnce());
  });

  it('lose a title marked already', async () => {
    held = [DUNE];
    const { result } = mount();
    await waitFor(() => expect(result.current.has(DUNE)).toBe(true));

    act(() => result.current.toggle(DUNE));

    expect(result.current.has(DUNE)).toBe(false);
    expect(unmark).toHaveBeenCalledWith(session.client, DUNE);
  });

  it('set a mark back when the server refuses it', async () => {
    mark.mockRejectedValueOnce(new Error('offline'));
    const { result, onChange } = mount();
    await waitFor(() => expect(load).toHaveBeenCalled());

    act(() => result.current.toggle(DUNE));

    await waitFor(() => expect(result.current.has(DUNE)).toBe(false));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('change nothing with no server to tell', () => {
    session.client = null;
    const { result } = mount();

    act(() => result.current.toggle(DUNE));

    expect(result.current.has(DUNE)).toBe(false);
    expect(mark).not.toHaveBeenCalled();
  });

  it('are asked again on refresh', async () => {
    const { result } = mount();
    await waitFor(() => expect(load).toHaveBeenCalledOnce());
    held = [DUNE];

    act(() => result.current.refresh());

    await waitFor(() => expect(result.current.has(DUNE)).toBe(true));
  });
});

it('cannot be read outside their provider', () => {
  expect(() => renderHook(() => pins.useMarks())).toThrow(
    'usePins() must be used inside <PinsProvider>',
  );
});
