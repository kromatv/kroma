import type { FlagValues } from '@kromatv/client/flags';
import type { CardSection, ContinueItem, MediaCard, SectionItem } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { FlagsProvider } from '@kromatv/core/react';
import { createInputTestHost, onScreen, press, steer } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  TvClientProvider,
  type TvNav,
  TvNavProvider,
  TvOutlet,
  type TvScreens,
  useNav,
} from '#tv/shared/navigation/router';
import { inFront, stubScreens } from '#tv/shared/navigation/router.fixtures';
import { scrollByHand } from '#tv/shared/hand-scroll.fixture';
import { mediaCard, mediaItem } from '#tv/shared/media.fixtures';
import { TvHome } from '#tv/features/catalog/tv-home.component';

const host = createInputTestHost();

const home = vi.hoisted(
  (): {
    sections: CardSection[];
    featured: SectionItem | null;
    movies: MediaCard[];
    resuming: ContinueItem[];
    revisit: () => undefined;
  } => ({
    sections: [],
    featured: null,
    movies: [],
    resuming: [],
    revisit: () => undefined,
  }),
);

vi.mock('#tv/shared/providers/connection', () => ({
  useConnection: () => ({ movies: home.movies, events: { listen: () => home.revisit } }),
}));
vi.mock('#tv/shared/providers/continue', () => ({
  useContinue: () => ({ items: home.resuming, revisit: home.revisit }),
}));
vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ revisit: home.revisit }),
}));
vi.mock('#tv/shared/providers/recommend', () => ({
  useRecommend: () => ({
    sections: home.sections,
    featured: home.featured,
    isAnswered: true,
    revisit: home.revisit,
  }),
}));
vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: () => false, revisit: home.revisit }),
}));
vi.mock('#tv/shared/navigation/use-root-back.hook', () => ({ useRootBack: () => undefined }));

const film = (id: string, title: string) => mediaCard({ id, title });

const DUNE = film('m1', 'Dune');

const section = (id: string, over: Partial<CardSection> = {}): CardSection => ({
  id,
  title: `Row ${id}`,
  layout: 'rail',
  notes: {},
  arrivals: {},
  items: [{ type: 'movie', item: film(`${id}-1`, `Film ${id}`) }],
  ...over,
});

const hero = (...items: MediaCard[]) =>
  section('hero', { layout: 'hero', items: items.map((item) => ({ type: 'movie', item })) });

function NavHandle({ onReady }: Readonly<{ onReady: (nav: TvNav) => void }>) {
  const nav = useNav();
  onReady(nav);
  return null;
}

interface Mounted {
  flags: FlagValues;
  ui: ReactNode;
  screens: TvScreens;
}

async function mount({
  flags = {},
  ui = <TvHome />,
  screens = stubScreens(),
}: Partial<Mounted> = {}) {
  const item = vi.fn(async (id: string) => mediaItem({ id, title: 'Dune' }));
  const client = fakeClient({
    media: {
      item,
      artwork: {
        backdropFor: () => null,
        posterFor: (m) => `poster:${m.id}`,
        showPosterFor: (s) => `poster:${s.id}`,
      },
    },
  });
  let nav!: TvNav;
  await act(async () => {
    host.render(
      onScreen(
        <FlagsProvider value={flags}>
          <TvClientProvider client={client}>
            <TvNavProvider screens={screens}>
              <NavHandle
                onReady={(n) => {
                  nav = n;
                }}
              />
              {ui}
            </TvNavProvider>
          </TvClientProvider>
        </FlagsProvider>,
        { remote: true },
      ),
    );
  });
  return { nav: () => nav, item };
}

const comesBefore = (first: string, second: string) =>
  screen.getByText(first).compareDocumentPosition(screen.getByText(second)) ===
  Node.DOCUMENT_POSITION_FOLLOWING;

beforeEach(() => {
  home.sections = [];
  home.featured = null;
  home.movies = [];
  home.resuming = [];
});

describe('TvHome', () => {
  it('opens on the hero section and draws the other sections as rows under it', async () => {
    home.sections = [hero(DUNE), section('a'), section('b')];
    await mount();

    expect(screen.getByLabelText('Play')).toBeTruthy();
    expect(screen.queryByText('Row hero')).toBeNull();
    expect(comesBefore('Dune', 'Row a')).toBe(true);
    expect(comesBefore('Row a', 'Row b')).toBe(true);
  });

  it('leaves a hero title in the rows the server put it in', async () => {
    home.sections = [hero(DUNE), section('a', { items: [{ type: 'movie', item: DUNE }] })];
    await mount();

    expect(screen.getByRole('button', { name: 'Dune, Movie' })).toBeTruthy();
  });

  it('keeps continue watching right under the hero, ahead of the server rows', async () => {
    const resumed = mediaItem({ id: 'e1', title: 'Pilot' });
    home.resuming = [
      { item: resumed, positionMs: 30, durationMs: 60, updatedAt: '' } satisfies ContinueItem,
    ];
    home.sections = [hero(DUNE), section('a')];
    await mount();

    expect(comesBefore('Continue watching', 'Row a')).toBe(true);
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('50');
  });

  it('gives the last title left part way the most room, for an account with the new layouts', async () => {
    home.resuming = ['e1', 'e2'].map((id) => ({
      item: mediaItem({ id, title: `Title ${id}`, durationMs: 3_600_000 }),
      positionMs: 1_800_000,
      durationMs: 3_600_000,
      updatedAt: '',
    }));
    const { nav } = await mount({ flags: { newLayouts: true } });

    await act(async () => press('Title e2, 30min left'));

    expect(screen.getByRole('button', { name: 'Resume, Title e1, 30min left' })).toBeTruthy();
    expect(screen.queryByText('Continue watching')).toBeNull();
    expect(nav().route).toMatchObject({ name: 'player', params: { item: { id: 'e2' } } });
  });

  it('resumes a title from continue watching in the player', async () => {
    const resumed = mediaItem({ id: 'e1', title: 'Pilot' });
    home.resuming = [{ item: resumed, positionMs: 30, durationMs: null, updatedAt: '' }];
    const { nav } = await mount();

    await act(async () => press('Pilot, Movie'));

    expect(nav().route).toEqual({ name: 'player', params: { item: resumed } });
  });

  it('draws no row for a section the server left empty', async () => {
    home.sections = [hero(DUNE), section('a', { items: [] }), section('b')];
    await mount();

    expect(screen.queryByText('Row a')).toBeNull();
    expect(screen.getByText('Row b')).toBeTruthy();
  });

  it('mounts the rows below the fold one at a time, as the focus comes down to them', async () => {
    home.sections = [hero(DUNE), ...['a', 'b', 'c', 'd', 'e'].map((id) => section(id))];
    await mount();
    const early = screen.queryByText('Row d');

    await steer('ArrowDown');
    await steer('ArrowDown');

    expect(early).toBeNull();
    expect(screen.getByText('Row d')).toBeTruthy();
    expect(screen.queryByText('Row e')).toBeNull();
  });

  it('mounts the next row as a hand scrolls to the end of the page, the focus left where it was', async () => {
    home.sections = [hero(DUNE), ...['a', 'b', 'c', 'd', 'e'].map((id) => section(id))];
    await mount();
    const early = screen.queryByText('Row d');

    await scrollByHand('Row a', 40);

    expect(early).toBeNull();
    expect(screen.getByText('Row d')).toBeTruthy();
  });

  it('plays the hero film after fetching what the card does not carry', async () => {
    home.sections = [hero(DUNE)];
    const { nav, item } = await mount();

    await act(async () => void fireEvent.click(screen.getByLabelText('Play')));

    expect(item).toHaveBeenCalledWith('m1');
    expect(nav().route.name).toBe('player');
  });

  it('opens the hero title on its own page from More info', async () => {
    home.sections = [hero(DUNE)];
    const { nav } = await mount();

    fireEvent.click(screen.getByLabelText('More info'));

    expect(nav().route).toEqual({ name: 'movie', params: { item: DUNE } });
  });

  it('opens on the first catalogue movie while the server has sent nothing yet', async () => {
    home.movies = [DUNE];
    await mount();

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('Featured')).toBeTruthy();
  });

  it('has the films page ready, unseen, once it is calm', async () => {
    home.sections = [hero(DUNE)];
    vi.useFakeTimers();
    const { nav } = await mount({ ui: <TvOutlet />, screens: stubScreens({ home: TvHome }) });
    await act(async () => nav().home());

    await act(async () => void vi.advanceTimersByTime(1000));
    const early = screen.queryByText('screen:grid');
    await act(async () => void vi.advanceTimersByTime(1000));

    expect(early).toBeNull();
    expect(screen.getByText('screen:grid')).toBeTruthy();
    expect(inFront('screen:grid')).toBeNull();
  });

  it('has the page of the title under the ring ready, unseen', async () => {
    home.sections = [hero(DUNE), section('a')];
    vi.useFakeTimers();
    const { nav } = await mount({ ui: <TvOutlet />, screens: stubScreens({ home: TvHome }) });
    await act(async () => nav().home());

    await steer('ArrowDown');
    await act(async () => void vi.advanceTimersByTime(400));

    expect(screen.getByText('screen:movie')).toBeTruthy();
    expect(inFront('screen:movie')).toBeNull();
  });

  it('opens that page with what the server said of the title meanwhile', async () => {
    home.sections = [hero(DUNE), section('a')];
    vi.useFakeTimers();
    const { nav, item } = await mount({ ui: <TvOutlet />, screens: stubScreens({ home: TvHome }) });
    await act(async () => nav().home());

    await steer('ArrowDown');
    await act(async () => void (await vi.advanceTimersByTimeAsync(400)));
    press('Film a, Movie');

    expect(item.mock.calls).toEqual([['a-1']]);
    expect(nav().route).toEqual({
      name: 'movie',
      params: { item: mediaItem({ id: 'a-1', title: 'Dune' }) },
    });
  });
});
