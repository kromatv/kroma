// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Store = { publish: ReturnType<typeof vi.fn>; clear: ReturnType<typeof vi.fn> };

const state = vi.hoisted((): { items: unknown[] | undefined; store: Store | null } => ({
  items: undefined,
  store: null,
}));
const client = vi.hoisted(() => ({
  query: { playback: { continueWatching: () => ({ queryKey: ['continue'] }) } },
}));
const translate = vi.hoisted(() => (key: string) => key);
const continueData = vi.hoisted(() =>
  vi.fn((items: unknown[]) => ({ data: { count: items.length }, images: [] })),
);

vi.mock('@kromatv/app/widgets', () => ({ continueData }));
vi.mock('@kromatv/widgets/native', () => ({
  get widgets() {
    return state.store;
  },
}));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ data: state.items }) }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => translate }));
vi.mock('#mobile/lib/session', () => ({ useClient: () => client }));

const { useContinueWidget } = await import('./continue-widget.hook');

function store(outcome: () => Promise<void> = () => Promise.resolve()): Store {
  return { publish: vi.fn(outcome), clear: vi.fn(outcome) };
}

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

beforeEach(() => {
  state.items = undefined;
  state.store = store();
});

afterEach(() => {
  continueData.mockClear();
});

describe('useContinueWidget', () => {
  it('publishes the resume list the home shows, in the reader language', () => {
    state.items = [{ id: 'a' }, { id: 'b' }];

    renderHook(() => useContinueWidget());

    expect(continueData).toHaveBeenCalledWith(state.items, { client, t: translate });
    expect(state.store?.publish).toHaveBeenCalledWith('continue', { count: 2 }, []);
  });

  it('waits for the resume list before publishing', () => {
    renderHook(() => useContinueWidget());

    expect(state.store?.publish).not.toHaveBeenCalled();
  });

  it('empties every widget when the profile is left', () => {
    state.items = [];
    const { unmount } = renderHook(() => useContinueWidget());

    unmount();

    expect(state.store?.clear).toHaveBeenCalledOnce();
  });

  it('does nothing in a build without widgets', () => {
    state.items = [{ id: 'a' }];
    state.store = null;

    const { unmount } = renderHook(() => useContinueWidget());
    unmount();

    expect(continueData).not.toHaveBeenCalled();
  });

  it('drops a publish or a clear the system refused', async () => {
    state.items = [{ id: 'a' }];
    state.store = store(() => Promise.reject(new Error('no extension')));
    const { unmount } = renderHook(() => useContinueWidget());

    unmount();
    await flush();

    expect(state.store.publish).toHaveBeenCalledOnce();
    expect(state.store.clear).toHaveBeenCalledOnce();
  });
});
