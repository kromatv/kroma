import { act, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { focused, holdOk, pick, remote, walk } from '#tv/features/catalog/catalog-stage.fixture';
import { addRecentSearch } from '#tv/features/catalog/search-history';
import { found, mount, movie, type } from '#tv/features/catalog/tv-search.fixtures';

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/reactions', () => ({
  useReactions: () => ({ of: () => null, set: () => undefined }),
}));
vi.mock('#tv/shared/providers/continue', () => ({
  useContinue: () => ({ refresh: () => undefined }),
}));

vi.mock('#tv/shared/providers/recommend', () => ({ useRecommend: () => ({ sections: [] }) }));

const cells = new Map<string, string>();

beforeEach(() => {
  cells.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => cells.get(key) ?? null,
    setItem: (key: string, value: string) => void cells.set(key, value),
  });
});

const TWO_FILMS = () =>
  Promise.resolve(
    found(
      { type: 'movie', item: movie('m1', 'Blade Runner') },
      { type: 'movie', item: movie('m2', 'Brazil') },
    ),
  );

async function searched() {
  const view = mount({ remote: true, search: TWO_FILMS });
  type('B');
  await screen.findByRole('button', { name: 'Blade Runner' });
  return view;
}

const presses = (key: string, times: number) => Array.from({ length: times }, () => key);

describe('the search screen under the remote', () => {
  it('goes from the keys to the recent searches below them, one pill at a time', async () => {
    addRecentSearch('dune');
    addRecentSearch('alien');
    mount({ remote: true });

    const opened = focused();
    const walked = await walk(['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowDown']);

    expect(opened).toBe('A');
    expect(walked).toEqual(['K', 'U', 'alien', 'dune', 'dune']);
  });

  it('goes from the end of a line of keys to the results beside them', async () => {
    await searched();

    const right = await walk(presses('ArrowRight', 12));

    expect(right.slice(7)).toEqual(['I', 'J', 'Blade Runner', 'Brazil', 'Brazil']);
  });

  it('goes to the first result on Enter after typing on a real keyboard', async () => {
    mount({ remote: true, search: TWO_FILMS, physicalKeyboard: true });
    await remote('b');
    await screen.findByRole('button', { name: 'Blade Runner' });

    await remote('Enter');

    expect(focused()).toBe('Blade Runner');
  });

  it('stays on the keys on Enter while nothing is found', async () => {
    mount({ remote: true, physicalKeyboard: true });
    await remote('b');

    await remote('Enter');

    expect(focused()).toBe('A');
  });

  it('leaves the screen on Back', async () => {
    const { nav } = mount({ remote: true });
    act(() => nav().go('search'));
    const before = nav().route.name;

    await remote('Escape');

    expect(before).toBe('search');
    expect(nav().route.name).toBe('profiles');
  });

  it('offers a way back to a pointer once there is a screen to go back to', async () => {
    const { nav } = mount({ remote: true });
    const first = screen.queryByRole('button', { name: 'Back' });
    act(() => nav().go('search'));

    await pick('Back');

    expect(first).toBeNull();
    expect(nav().route.name).toBe('profiles');
  });

  it('opens the menu of a result held under OK, which Back closes', async () => {
    const { nav } = await searched();
    act(() => nav().go('search'));
    await walk(presses('ArrowRight', 10));

    await holdOk();
    const offered = screen.queryByRole('dialog', { name: 'Blade Runner' });
    await remote('Escape');

    expect(offered).toBeTruthy();
    expect(nav().route.name).toBe('search');
  });

  it('has the microphone beside the field', async () => {
    mount({ remote: true, voiceSearch: { available: () => true, Session: () => null } });

    await pick('Voice search');

    expect(screen.getByText('Speak now…')).toBeTruthy();
  });
});
