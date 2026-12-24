// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';

const choose = vi.hoisted(() => vi.fn());
const server = vi.hoisted(() => ({ downloads: true }));

vi.mock('expo-router', () => ({ useRouter: () => ({}) }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({
    choose,
    stateFor: () => ({ status: 'none' }),
    canDownload: () => server.downloads,
  }),
}));
vi.mock('#mobile/lib/my-list.hook', () => ({
  useMyList: () => ({ inList: false, toggle: vi.fn() }),
}));
vi.mock('#mobile/lib/reaction.hook', () => ({
  useReaction: () => ({ reaction: null, choose: vi.fn() }),
}));

const { PlayerTitleActions } = await import('./player-title-actions.component');

function rounds(): (string | null)[] {
  return screen.queryAllByRole('button').map((round) => round.getAttribute('aria-label'));
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  server.downloads = true;
});

describe('the rounds under the title in the player', () => {
  it('offer an episode its download, My List and the way to its series', () => {
    render(<PlayerTitleActions item={episodeOf('show_1')} online onLeave={vi.fn()} />);

    expect(rounds()).toEqual(['offline.download', 'nav.myList', 'content.openShow']);
  });

  it('go to the series of the episode playing', () => {
    const leave = vi.fn();
    render(<PlayerTitleActions item={episodeOf('show_1')} online onLeave={leave} />);

    fireEvent.click(screen.getByRole('button', { name: 'content.openShow' }));

    expect(leave).toHaveBeenCalledWith('/show/show_1');
  });

  it('start the download of what is playing', () => {
    const film = movie([]);
    render(<PlayerTitleActions item={film} online onLeave={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'offline.download' }));

    expect(choose).toHaveBeenCalledWith(film);
  });

  it('offer a film its download, My List and a rating', () => {
    render(<PlayerTitleActions item={movie([])} online onLeave={vi.fn()} />);

    expect(rounds()).toEqual(['offline.download', 'nav.myList', 'content.rate']);
  });

  it('leave the download out where the server gives none', () => {
    server.downloads = false;

    render(<PlayerTitleActions item={movie([])} online onLeave={vi.fn()} />);

    expect(rounds()).toEqual(['nav.myList', 'content.rate']);
  });

  it('stay away while a downloaded file plays offline', () => {
    render(<PlayerTitleActions item={episodeOf('show_1')} online={false} onLeave={vi.fn()} />);

    expect(rounds()).toEqual([]);
  });
});
