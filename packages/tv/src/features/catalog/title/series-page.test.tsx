import type { MediaItem, ShowDetail } from '@kromatv/client/media';
import { FlagsProvider } from '@kromatv/core/react';
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  catalogClient,
  focused,
  openCatalog,
  pick,
  remote,
  walk,
} from '#tv/features/catalog/catalog-stage.fixture';
import { mediaItem, metadata, show } from '#tv/shared/media.fixtures';
import { TvShow } from './title-screens.component';

const marks = vi.hoisted(() => ({ watched: new Set<string>(), toggle: vi.fn() }));

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: (id: string) => marks.watched.has(id), toggle: marks.toggle }),
}));
vi.mock('#tv/shared/providers/mylist.component', () => ({
  useMyList: () => ({ has: () => false, toggle: () => undefined }),
}));
vi.mock('#tv/shared/providers/reactions', () => ({
  useReactions: () => ({ of: () => null, set: () => undefined }),
}));

const HOUR = 60 * 60_000;
const WHEEL_RESTS_MS = 200;
const DRAMA = metadata({ genres: ['Drama'] });
const SILO = show({ id: 's1', title: 'Silo', seasonCount: 2, episodeCount: 12, metadata: DRAMA });

const episode = (season: number, number: number): MediaItem =>
  mediaItem({
    id: `s${season}e${number}`,
    kind: 'episode',
    title: 'Silo',
    season,
    episode: number,
    episodeTitle: `Episode ${season}.${number}`,
    durationMs: HOUR,
  });

const season = (number: number, count: number) => ({
  number,
  overview: `What season ${number} is about.`,
  episodes: Array.from({ length: count }, (_, at) => episode(number, at + 1)),
});

const DETAIL: ShowDetail = {
  show: {
    ...SILO,
    metadata: metadata({
      genres: ['Drama'],
      cast: [{ name: 'Rebecca Ferguson', character: 'Juliette', profileUrl: null }],
    }),
  },
  seasons: [season(1, 2), season(2, 10)],
};

const DARK = show({ id: 's2', title: 'Dark', metadata: DRAMA });

function Switched() {
  return (
    <FlagsProvider value={{ newTitlePages: true }}>
      <TvShow />
    </FlagsProvider>
  );
}

interface Seen {
  detail?: ShowDetail;
  next?: MediaItem;
  positionMs?: number;
}

async function openSeries({ detail = DETAIL, next = episode(2, 3), positionMs = 0 }: Seen = {}) {
  const client = catalogClient({
    media: { show: async () => detail },
    playback: {
      upNext: async () => ({ item: next, resume: positionMs > 0 }),
      progress: async () =>
        positionMs > 0
          ? [{ itemId: next.id, positionMs, durationMs: HOUR, updatedAt: '', resumable: true }]
          : [],
    },
  });
  const connection = { shows: [SILO, DARK] };
  const stage = await openCatalog({ screens: { show: Switched }, client, connection }, (nav) =>
    nav.go('show', { show: SILO }),
  );
  await screen.findByText('Similar titles');
  return stage;
}

afterEach(() => {
  marks.watched.clear();
});

describe('the new page of a series on a television', () => {
  it('starts on the episode the viewer goes on with', async () => {
    await openSeries();

    expect(focused()).toBe('Play S2E3');
  });

  it('walks down to the episode to go on with, then to those after it', async () => {
    await openSeries();

    const walked = await walk(['ArrowDown', 'ArrowDown']);

    expect(walked).toEqual(['Episode 2.3, Episode 3 · 1h00', 'Episode 2.4, Episode 4 · 1h00']);
  });

  it('walks down from the last episode to the people', async () => {
    await openSeries({ next: episode(2, 10) });

    const walked = await walk(['ArrowDown', 'ArrowDown']);

    expect(walked.at(-1)).toBe('Juliette, Rebecca Ferguson');
  });

  it('leads past a long list to the people from what is told beside it', async () => {
    await openSeries();

    const walked = await walk(['ArrowDown', 'ArrowRight', 'ArrowDown']);

    expect(walked.at(-1)).toBe('Juliette, Rebecca Ferguson');
  });

  it('goes on from the last episode of a season to the first of the next', async () => {
    await openSeries({ next: episode(1, 2) });

    const walked = await walk(['ArrowDown', 'ArrowDown']);

    expect(walked).toEqual(['Episode 1.2, Episode 2 · 1h00', 'Episode 2.1, Episode 1 · 1h00']);
    expect(screen.getByText('10 episodes')).toBeTruthy();
  });

  it('tells of the season under the remote, and leads to its first episode', async () => {
    await openSeries();
    await walk(['ArrowDown']);

    const seasons = await walk(['ArrowLeft', 'ArrowUp']);

    expect(seasons).toEqual(['Season 2', 'Season 1']);
    expect(await screen.findByText('What season 1 is about.')).toBeTruthy();
    expect(await walk(['ArrowRight'])).toEqual(['Episode 1.1, Episode 1 · 1h00']);
  });

  it('comes back to the episode the remote lands on, once a wheel took the list past it', async () => {
    await openSeries({ detail: { ...DETAIL, seasons: [season(1, 40)] }, next: episode(1, 1) });
    fireEvent.wheel(screen.getByText('Episode 1.2'), { deltaY: 5000 });
    await act(() => new Promise((resolve) => setTimeout(resolve, WHEEL_RESTS_MS)));
    const away = screen.queryByText('Episode 1.5');

    await walk(['ArrowDown']);

    expect(away).toBeNull();
    expect(focused()).toBe('Episode 1.1, Episode 1 · 1h00');
    expect(screen.getByText('Episode 1.5')).toBeTruthy();
  });

  it('is one list with no seasons beside it for a series of one season', async () => {
    await openSeries({ detail: { ...DETAIL, seasons: [season(1, 2)] }, next: episode(1, 1) });

    await walk(['ArrowDown', 'ArrowLeft']);

    expect(focused()).toBe('Episode 1.1, Episode 1 · 1h00');
    expect(screen.queryByText('Season 1')).toBeNull();
  });

  it('plays an episode from its line', async () => {
    const { nav } = await openSeries();

    await pick('Episode 2.3, Episode 3 · 1h00');

    expect(nav().route).toMatchObject({ name: 'player', params: { item: { id: 's2e3' } } });
  });

  it('says how much is left of an episode under way, and lets it be marked as seen', async () => {
    await openSeries({ positionMs: HOUR / 2 });
    await walk(['ArrowDown']);

    expect(focused()).toBe('Episode 2.3, Episode 3 · 30min left');
    await pick('Mark as watched');

    expect(marks.toggle).toHaveBeenCalledWith('s2e3');
  });

  it('says which episodes were seen', async () => {
    marks.watched.add('s2e3');

    await openSeries();

    expect(screen.getByLabelText('Episode 2.3, Episode 3 · Watched')).toBeTruthy();
  });

  it('goes back where it was opened from', async () => {
    await openSeries();

    await remote('Escape');

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });
});
