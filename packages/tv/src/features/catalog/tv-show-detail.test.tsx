import type { MediaItem, ShowDetail, UpNext } from '@kromatv/client/media';
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mediaItem, metadata, show } from '#tv/shared/media.fixtures';
import {
  catalogClient,
  focused,
  openCatalog,
  pick,
  remote,
  walk,
} from '#tv/features/catalog/catalog-stage.fixture';
import { cutText } from '#tv/features/catalog/long-text.fixture';
import { pendingAnswer } from '#tv/shared/pending-answer.fixture';
import { FilmAheadProvider } from '#tv/shared/playback/film-ahead.component';
import { TvShowDetail } from '#tv/features/catalog/tv-show-detail.component';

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

const SILO = show({ id: 's1', title: 'Silo', year: 2023, seasonCount: 2, episodeCount: 3 });

const episode = (season: number, number: number, episodeTitle: string) =>
  mediaItem({
    id: `s${season}e${number}`,
    kind: 'episode',
    title: 'Silo',
    season,
    episode: number,
    episodeTitle,
    durationMs: 60 * 60_000,
  });

const FREEDOM = episode(1, 1, 'Freedom Day');
const HOLSTON = episode(1, 2, 'Holston’s Pick');
const ENGINEER = episode(2, 1, 'The Engineer');

const DETAIL: ShowDetail = {
  show: {
    ...SILO,
    metadata: metadata({
      cast: [{ name: 'Rebecca Ferguson', character: 'Juliette', profileUrl: null }],
    }),
  },
  seasons: [
    { number: 1, episodes: [FREEDOM, HOLSTON] },
    {
      number: 2,
      episodes: [ENGINEER],
      cast: [{ name: 'Steve Zahn', character: 'Solo', profileUrl: null }],
    },
  ],
};

const NEVER = new Promise<never>(() => undefined);

interface Answers {
  detail?: () => Promise<ShowDetail>;
  upNext?: () => Promise<UpNext | null>;
}

function open({ detail = async () => DETAIL, upNext = async () => null }: Answers = {}) {
  const client = catalogClient({ media: { show: detail }, playback: { upNext } });
  return openCatalog({ screens: { show: TvShowDetail }, client }, (nav) =>
    nav.go('show', { show: SILO }),
  );
}

afterEach(() => {
  marks.watched.clear();
});

describe('a series page under a remote', () => {
  it('starts on the play button', async () => {
    await open();

    expect(focused()).toBe('Play S1E1');
  });

  it('walks down from the actions to the seasons, the cast, then the episodes', async () => {
    await open();

    const walked = await walk(['ArrowDown', 'ArrowDown', 'ArrowDown']);

    expect(walked).toEqual([
      expect.stringContaining('Season 1'),
      'See titles with Rebecca Ferguson',
      'Play',
    ]);
  });

  it('keeps that order when the episodes land after the cast', async () => {
    const { answer, land } = pendingAnswer<ShowDetail>();
    const { go } = await open({ detail: () => answer });
    await go(() => land(DETAIL));

    await remote('ArrowDown');

    expect(focused()).toContain('Season 1');
  });

  it('leaves for the screen it came from on Back', async () => {
    await open();

    await remote('Escape');

    expect(screen.getByText('screen:profiles')).toBeTruthy();
  });

  it('closes an open menu on Back before leaving the page', async () => {
    await open();
    await pick('More');

    await remote('Escape');

    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByText('Silo')).toBeTruthy();
  });
});

const Ahead = ({ item }: Readonly<{ item: MediaItem }>) => (
  <p>{`${item.episodeTitle} got ready`}</p>
);

const ReadyPage = () => (
  <FilmAheadProvider value={{ Ahead }}>
    <TvShowDetail />
  </FilmAheadProvider>
);

describe('the play button of a series', () => {
  it('has the episode it plays got ready while the page is read', async () => {
    const client = catalogClient({
      media: { show: async () => DETAIL },
      playback: { upNext: async () => ({ item: ENGINEER, resume: false }) },
    });

    await openCatalog({ screens: { show: ReadyPage }, client }, (nav) =>
      nav.go('show', { show: SILO }),
    );

    expect(screen.getByText('The Engineer got ready')).toBeTruthy();
  });

  it('resumes the episode the server continues with', async () => {
    const { nav } = await open({ upNext: async () => ({ item: HOLSTON, resume: true }) });

    await pick('Resume S1E2');

    expect(nav().route).toEqual({ name: 'player', params: { item: HOLSTON } });
  });

  it('plays the next episode from its start when none is under way', async () => {
    const { nav } = await open({ upNext: async () => ({ item: ENGINEER, resume: false }) });

    await pick('Play S2E1');

    expect(nav().route).toEqual({ name: 'player', params: { item: ENGINEER } });
  });

  it('plays the first episode of the season on screen when the server names none', async () => {
    const { nav } = await open();

    await pick('Play S1E1');

    expect(nav().route).toEqual({ name: 'player', params: { item: FREEDOM } });
  });

  it('holds the focus and does nothing while there is no episode to play', async () => {
    const { nav } = await open({ detail: () => NEVER });
    const before = focused();

    await pick('Play');

    expect(before).toBe('Play');
    expect(nav().route.name).toBe('show');
  });
});

describe('what a series page says', () => {
  it('gives the year and how many seasons and episodes there are', async () => {
    await open();

    expect(screen.getByText('2023 · 2 seasons · 3 episodes')).toBeTruthy();
  });

  it('says when the episode the button plays would end', async () => {
    await open();

    expect(screen.getByText(/if you start now/)).toBeTruthy();
  });

  it('says the episodes are loading until they land', async () => {
    const { go } = await open({ detail: () => NEVER });
    await go(() => undefined);

    expect(screen.getByText('Loading episodes…')).toBeTruthy();
  });

  it('says why the episodes would not load', async () => {
    await open({ detail: () => Promise.reject(new Error('gone')) });

    expect(screen.getByText("Couldn't load the episodes. gone")).toBeTruthy();
    expect(screen.queryByText('Loading episodes…')).toBeNull();
  });
});

describe('the recap of an episode the page cuts', () => {
  it('opens under the series and the number of the episode', async () => {
    const recap = 'A sheriff walks out of the silo.';
    const cut = { ...FREEDOM, metadata: metadata({ overview: recap }) };
    const { nav } = await open({
      detail: async () => ({ ...DETAIL, seasons: [{ number: 1, episodes: [cut, HOLSTON] }] }),
    });
    cutText(recap);

    await pick('Read more');

    expect(nav().route).toEqual({
      name: 'reading',
      params: { kicker: 'Silo · S01E01', title: 'Freedom Day', text: recap },
    });
  });
});

describe('the seasons of a series page', () => {
  it('shows the episodes and the cast of the season picked', async () => {
    await open();

    await pick(/Season 2/);

    expect(screen.getByText('The Engineer')).toBeTruthy();
    expect(screen.queryByText('Freedom Day')).toBeNull();
    expect(screen.getByText('Steve Zahn')).toBeTruthy();
    expect(screen.queryByText('Rebecca Ferguson')).toBeNull();
  });

  it('heads the episodes with the banner of the season on screen, when it has one', async () => {
    const seasons = DETAIL.seasons.map((season) => ({
      ...season,
      bannerUrl: season.number === 2 ? '/api/images/banner.webp' : null,
    }));
    const { container } = await open({ detail: async () => ({ ...DETAIL, seasons }) });
    const banner = () => container.querySelector('img[src="/api/images/banner.webp"]');
    expect(banner()).toBeNull();

    await pick(/Season 2/);

    expect(banner()).toBeTruthy();
  });

  it('offers no choice of season for a series that has one', async () => {
    const [first] = DETAIL.seasons;
    await open({ detail: async () => ({ ...DETAIL, seasons: first ? [first] : [] }) });

    expect(screen.queryByText('SEASONS')).toBeNull();
    expect(screen.getByText('Freedom Day')).toBeTruthy();
  });

  it('counts how many episodes of the season were watched', async () => {
    marks.watched.add(HOLSTON.id);

    await open();

    expect(screen.getByText('1 of 2 watched')).toBeTruthy();
  });
});

describe('the episodes of a series page', () => {
  it('plays the episode whose play button is pressed', async () => {
    const { nav } = await open();
    await pick(/Season 2/);

    await pick('Play');

    expect(nav().route).toEqual({ name: 'player', params: { item: ENGINEER } });
  });

  it('marks an episode watched', async () => {
    await open();
    await pick(/Season 2/);

    await pick('Mark as watched');

    expect(marks.toggle).toHaveBeenCalledWith(ENGINEER.id);
  });

  it('reports an episode under the name of its series', async () => {
    const { nav } = await open();
    await pick(/Season 2/);

    await pick('Report');

    expect(nav().route).toEqual({
      name: 'report',
      params: { kind: 'episode', id: ENGINEER.id, title: 'Silo · S02E01' },
    });
  });

  it('reports the series with the episodes of the season on screen to choose from', async () => {
    const { nav } = await open();
    await pick('More');

    await pick('Report a problem', 'menuitem');

    expect(nav().route).toEqual({
      name: 'report',
      params: {
        kind: 'show',
        id: SILO.id,
        title: 'Silo',
        episodes: [
          { id: FREEDOM.id, label: 'S01E01' },
          { id: HOLSTON.id, label: 'S01E02' },
        ],
      },
    });
  });

  it('names an episode with no number by its title, on the choices and on the play button', async () => {
    const reunion = { ...FREEDOM, season: null, episode: null, episodeTitle: 'The Reunion' };
    const bare = {
      ...HOLSTON,
      season: null,
      episode: null,
      title: 'silo.extra',
      episodeTitle: null,
    };
    const { nav } = await open({
      detail: async () => ({ show: SILO, seasons: [{ number: 0, episodes: [reunion, bare] }] }),
    });
    expect(focused()).toBe('Play');
    await pick('More');

    await pick('Report a problem', 'menuitem');

    expect(nav().route).toMatchObject({
      params: { episodes: [{ label: 'The Reunion' }, { label: 'silo.extra' }] },
    });
  });
});
