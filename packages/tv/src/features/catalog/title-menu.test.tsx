import type { MediaItem, Show, UpNext } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { createInputTestHost, onScreen } from '@kromatv/ui/testing';
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TvClientProvider, TvNavProvider, TvOutlet, useNav } from '#tv/shared/navigation/router';
import { stubScreens } from '#tv/shared/navigation/router.fixtures';
import { type HeldTitle, useTitleMenu } from '#tv/features/catalog/title-menu.hook';

const inputHost = createInputTestHost();

const state = vi.hoisted(() => ({
  listed: new Set<string>(),
  seen: new Set<string>(),
  toggleList: vi.fn(),
  toggleSeen: vi.fn(),
  refused: new Set<string>(),
  react: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ has: (id: string) => state.listed.has(id), toggle: state.toggleList }),
}));

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: (id: string) => state.seen.has(id), toggle: state.toggleSeen }),
}));

vi.mock('#tv/shared/providers/reactions', () => ({
  useReactions: () => ({
    of: (id: string) => (state.refused.has(id) ? 'not-for-me' : null),
    set: state.react,
  }),
}));

vi.mock('#tv/shared/providers/continue', () => ({
  useContinue: () => ({ refresh: state.refresh }),
}));

vi.mock('#tv/shared/providers/connection', () => ({
  useConnection: () => ({ shows: [SILO] }),
}));

const DUNE = {
  id: 'm1',
  title: 'Dune',
  kind: 'movie',
  showId: null,
  season: null,
  episode: null,
} as unknown as MediaItem;
const SILO = vi.hoisted(() => ({ id: 's1', title: 'Silo' })) as unknown as Show;
const EPISODE = {
  id: 'e1',
  title: 'Le Pacte',
  kind: 'episode',
  showId: 's1',
  season: null,
  episode: null,
} as unknown as MediaItem;
const NEXT = {
  id: 'e2',
  title: 'Holston',
  kind: 'episode',
  season: 1,
  episode: 2,
} as unknown as MediaItem;

afterEach(() => {
  state.listed.clear();
  state.seen.clear();
  state.refused.clear();
});

function Screen({
  title,
  onBack,
  onReady,
}: Readonly<{
  title: HeldTitle;
  onBack: (() => void) | undefined;
  onReady: (menu: ReturnType<typeof useTitleMenu>, nav: ReturnType<typeof useNav>) => void;
}>) {
  const menu = useTitleMenu(onBack);
  onReady(menu, useNav());
  return (
    <>
      <button type="button" onClick={() => menu.open(title)}>
        hold
      </button>
      {menu.menu}
    </>
  );
}

function hold() {
  fireEvent.click(screen.getByText('hold'));
}

function mount(title: HeldTitle, unbound = false) {
  const forget = vi.fn(async () => undefined);
  const upNext = vi.fn(async (): Promise<UpNext | null> => ({ item: NEXT, resume: true }));
  const whole = vi.fn(async () => NEXT);
  const client = fakeClient({
    playback: { forget, upNext },
    media: {
      item: whole,
      artwork: { backdropFor: () => null, posterFor: () => '', showPosterFor: () => '' },
    },
  });
  const onBack = vi.fn();
  let menu!: ReturnType<typeof useTitleMenu>;
  let nav!: ReturnType<typeof useNav>;
  inputHost.render(
    onScreen(
      <TvClientProvider client={client}>
        <TvNavProvider screens={stubScreens()}>
          <Screen
            title={title}
            onBack={unbound ? undefined : onBack}
            onReady={(m, n) => {
              menu = m;
              nav = n;
            }}
          />
          <TvOutlet />
        </TvNavProvider>
      </TvClientProvider>,
    ),
  );
  return { forget, upNext, whole, onBack, menu: () => menu, nav: () => nav };
}

const rows = (name: string) =>
  within(screen.getByRole('dialog', { name }))
    .getAllByRole('button')
    .map((row) => row.textContent);

describe('the title menu', () => {
  it('offers a film its play, list, watched, refusal and report rows, named for the film', () => {
    mount({ kind: 'movie', item: DUNE });

    hold();

    expect(screen.getByRole('dialog', { name: 'Dune' })).toBeTruthy();
    expect(rows('Dune')).toEqual([
      'Play',
      'Add to my list',
      'Mark as watched',
      'Not for me',
      'Report a problem',
    ]);
  });

  it('offers a series the opposite of what it already is', () => {
    state.listed.add('s1');
    state.seen.add('s1');
    state.refused.add('s1');
    mount({ kind: 'show', item: SILO });

    hold();

    expect(rows('Silo')).toEqual([
      'Play',
      'Remove from my list',
      'Mark as unwatched',
      'Recommend it again',
      'Report a problem',
    ]);
  });

  it('names the episode a series continues with, and starts it', async () => {
    const { upNext } = mount({ kind: 'show', item: SILO });
    hold();

    fireEvent.click(await screen.findByText('Resume S1E2'));

    expect(await screen.findByText('screen:player')).toBeTruthy();
    expect(upNext).toHaveBeenCalledWith('s1');
  });

  it('starts a series pressed before the server said where it stands', async () => {
    const { upNext } = mount({ kind: 'show', item: SILO });
    const answers: ((next: UpNext) => void)[] = [];
    upNext.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
    hold();

    fireEvent.click(screen.getByText('Play'));
    await act(async () => answers.at(-1)?.({ item: NEXT, resume: false }));

    expect(await screen.findByText('screen:player')).toBeTruthy();
  });

  it.each([
    ['has nothing left to play', async () => null],
    ['does not answer', () => Promise.reject(new Error('unreachable'))],
  ])('starts nothing when the server %s', async (_when, answer) => {
    const { upNext } = mount({ kind: 'show', item: SILO });
    upNext.mockImplementation(answer);
    hold();

    await act(async () => fireEvent.click(screen.getByText('Play')));

    expect(screen.queryByText('screen:player')).toBeNull();
  });

  it('starts the film it was opened on', async () => {
    const whole = { ...DUNE, files: [] };
    mount({ kind: 'movie', item: whole });
    hold();

    await act(async () => fireEvent.click(screen.getByText('Play')));

    expect(screen.getByText('screen:player')).toBeTruthy();
  });

  it.each<[string, HeldTitle, object]>([
    ['a film', { kind: 'movie', item: DUNE }, { kind: 'movie', id: 'm1', title: 'Dune' }],
    ['a series', { kind: 'show', item: SILO }, { kind: 'show', id: 's1', title: 'Silo' }],
    [
      'an episode',
      { kind: 'episode', item: EPISODE },
      { kind: 'episode', id: 'e1', title: 'Le Pacte' },
    ],
  ])('reports %s for what it is', (_what, title, params) => {
    const { nav } = mount(title);
    hold();

    fireEvent.click(screen.getByText('Report a problem'));

    expect(nav().route).toEqual({ name: 'report', params });
  });

  it('opens the page of a Continue watching film', () => {
    mount({ kind: 'resume', item: DUNE, progress: 0.3 });
    hold();

    fireEvent.click(screen.getByText('More info'));

    expect(screen.getByText('screen:movie')).toBeTruthy();
  });

  it('resumes a Continue watching tile from its first row', async () => {
    mount({ kind: 'resume', item: DUNE, progress: 0.3 });
    hold();

    fireEvent.click(screen.getByText('Resume'));

    expect(await screen.findByText('screen:player')).toBeTruthy();
  });

  it('toggles the list for the title it was opened on', () => {
    mount({ kind: 'show', item: SILO });
    hold();

    fireEvent.click(screen.getByText('Add to my list'));

    expect(state.toggleList).toHaveBeenCalledWith('s1');
  });

  it('turns down the title it was opened on', () => {
    mount({ kind: 'movie', item: DUNE });
    hold();

    fireEvent.click(screen.getByText('Not for me'));

    expect(state.react).toHaveBeenCalledWith('m1', 'not-for-me');
  });

  it('recommends a title turned down again', () => {
    state.refused.add('m1');
    mount({ kind: 'movie', item: DUNE });
    hold();

    fireEvent.click(screen.getByText('Recommend it again'));

    expect(state.react).toHaveBeenCalledWith('m1', null);
  });

  it('takes a Continue watching episode off the rail, and refreshes the rail after', async () => {
    const { forget } = mount({ kind: 'resume', item: EPISODE, progress: 0.4 });
    hold();

    expect(rows('Le Pacte')).toEqual([
      'Resume',
      'Go to series',
      'Remove from Continue watching',
      'Report a problem',
    ]);
    await act(async () => {
      fireEvent.click(screen.getByText('Remove from Continue watching'));
    });

    expect(forget).toHaveBeenCalledWith('e1');
    expect(state.refresh).toHaveBeenCalled();
  });

  it('offers a Continue watching film more info, and a report like every title', () => {
    mount({ kind: 'resume', item: DUNE, progress: 0.3 });

    hold();

    expect(rows('Dune')).toEqual([
      'Resume',
      'More info',
      'Remove from Continue watching',
      'Report a problem',
    ]);
  });

  it.each([
    ['its series', EPISODE, ['Go to series']],
    ['no series it does not have', { ...EPISODE, showId: null }, []],
  ])('offers an episode its play, %s, watched and report rows', (_, item, series) => {
    mount({ kind: 'episode', item });

    hold();

    expect(rows('Le Pacte')).toEqual(['Play', ...series, 'Mark as watched', 'Report a problem']);
  });

  it('reads the whole of an episode a search found before it plays', async () => {
    const { whole, nav } = mount({ kind: 'episode', item: EPISODE });
    hold();

    fireEvent.click(screen.getByText('Play'));

    expect(await screen.findByText('screen:player')).toBeTruthy();
    expect(whole).toHaveBeenCalledWith('e1');
    expect(nav().route).toEqual({ name: 'player', params: { item: NEXT } });
  });

  it('opens the series an episode belongs to', () => {
    mount({ kind: 'episode', item: EPISODE });
    hold();

    fireEvent.click(screen.getByText('Go to series'));

    expect(screen.getByText('screen:show')).toBeTruthy();
  });

  it('lets Back through to the menu while it is up, and to the screen once it is not', () => {
    const { onBack, menu } = mount({ kind: 'movie', item: DUNE });

    const before = menu().onBack?.();
    hold();
    const during = menu().onBack?.();

    expect(before).toBeUndefined();
    expect(during).toBe(false);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('binds no Back on a screen that binds none, so the first screen lets the television leave', () => {
    const { menu } = mount({ kind: 'movie', item: DUNE }, true);

    const before = menu().onBack;
    hold();

    expect(before).toBeUndefined();
    expect(menu().onBack).toBeUndefined();
  });
});
