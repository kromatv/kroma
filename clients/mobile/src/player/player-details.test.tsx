// @vitest-environment jsdom

import { MediaItem } from '@kromatv/client/media';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps, ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';

const together = vi.hoisted(() => ({ now: false }));

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/components/ui', () => ({
  ExpandableText: ({ children }: { children: ReactNode }) => <p>{children}</p>,
}));
vi.mock('#mobile/components/fade-image.component', () => ({
  FadeImage: ({ uri }: { uri: string | null }) => <img alt="" src={uri ?? undefined} />,
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    media: { artwork: { backdropFor: () => '/backdrop', posterFor: () => '/poster' } },
  }),
}));
vi.mock('./player-title-actions.component', () => ({ PlayerTitleActions: () => null }));
vi.mock('./room/player-room', () => ({ useInRoom: () => together.now }));
vi.mock('./room/room-chrome.component', () => ({
  RoomInstead: ({ children }: { children: ReactNode }) => children,
}));

const { PlayerDetails } = await import('./player-details.component');

afterEach(() => {
  together.now = false;
  cleanup();
});

const BARE = movie([]);
const FILM = MediaItem.parse({ ...BARE, id: 'heat', year: 1995, durationMs: 10_200_000 });
const EPISODE = episodeOf('office');

const KNOWN = {
  provider: 'tmdb',
  tmdbId: 949,
  title: 'Heat (1995)',
  rating: 7.94,
  overview: 'A heist.',
  genres: [],
  tmdbUrl: 'https://tmdb.test/949',
};

type Details = ComponentProps<typeof PlayerDetails>;

function showDetails(props: Partial<Details> = {}) {
  const details: Details = {
    item: FILM,
    audio: 'French',
    subtitle: 'Off',
    rate: 1.5,
    similar: [],
    onOpenSheet: vi.fn(),
    onPlay: vi.fn(),
    online: true,
    onLeave: vi.fn(),
    ...props,
  };
  render(<PlayerDetails {...details} />);
  return details;
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('what the details say of the title', () => {
  it('names a film, its year and its length', () => {
    showDetails();

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(screen.getByText(/^1995 · /)).toBeTruthy();
  });

  it('shows the note and the summary the catalogue has', () => {
    showDetails({ item: { ...FILM, metadata: KNOWN } });

    expect(screen.getByText('Heat (1995)')).toBeTruthy();
    expect(screen.getByText('7.9')).toBeTruthy();
    expect(screen.getByText('A heist.')).toBeTruthy();
  });

  it('names the series, then the episode', () => {
    showDetails({ item: EPISODE });

    expect(screen.getByText('The Office')).toBeTruthy();
    expect(screen.getByText('S02E01 · The Dundies')).toBeTruthy();
  });
});

describe('the settings in the details', () => {
  it.each([
    ['player.audioTrack: French', 'audio'],
    ['player.subtitles: Off', 'subtitles'],
    ['player.speed: 1.5×', 'speed'],
  ])('%s opens the sheet on %s', (row, view) => {
    const { onOpenSheet } = showDetails();

    press(row);

    expect(onOpenSheet).toHaveBeenCalledExactlyOnceWith(view);
  });

  it('leaves the speed to the room while it plays in one', () => {
    together.now = true;

    showDetails();

    expect(screen.queryByRole('button', { name: /player.speed/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'player.subtitles: Off' })).toBeTruthy();
  });
});

describe('what to watch after', () => {
  it('is the next episode, before any title like it', () => {
    const { onPlay } = showDetails({ next: EPISODE, similar: [FILM] });

    press('player.nextEpisode');

    expect(screen.getByText('S02E01')).toBeTruthy();
    expect(screen.queryByText('content.similarTitles')).toBeNull();
    expect(onPlay).toHaveBeenCalledExactlyOnceWith(EPISODE);
  });

  it('is up to eight titles like a film', () => {
    const similar = Array.from({ length: 9 }, (_, index) =>
      MediaItem.parse({ ...BARE, id: `like-${index}`, title: `Like ${index}` }),
    );
    const { onPlay } = showDetails({ similar });

    press('player.play Like 7');

    expect(onPlay).toHaveBeenCalledExactlyOnceWith(similar[7]);
    expect(screen.queryByText('Like 8')).toBeNull();
  });

  it('dates a title like it when its year is known', () => {
    showDetails({ item: EPISODE, similar: [FILM] });

    expect(screen.getByText('1995')).toBeTruthy();
  });

  it('is nothing when the server knows of nothing', () => {
    showDetails();

    expect(screen.queryByText('content.similarTitles')).toBeNull();
    expect(screen.queryByText('player.upNextTitle')).toBeNull();
  });
});
