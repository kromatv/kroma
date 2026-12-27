import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DownloadState } from '#mobile/lib/downloads';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';

const choose = vi.hoisted(() => vi.fn());
const server = vi.hoisted((): { downloads: boolean; state: DownloadState } => ({
  downloads: true,
  state: { status: 'none' },
}));

vi.mock('expo-router', () => ({ useRouter: () => ({}) }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({
    choose,
    stateFor: () => server.state,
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
  server.downloads = true;
  server.state = { status: 'none' };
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

  it.each([
    { status: 'preparing', progress: 0.4 } as const,
    { status: 'downloading', progress: 0.4 } as const,
    { status: 'paused', progress: 0.4 } as const,
  ])('wear a ring for how far the download is ($status)', (state) => {
    server.state = state;

    render(<PlayerTitleActions item={movie([])} online onLeave={vi.fn()} />);

    expect(screen.getByRole('progressbar', { hidden: true }).getAttribute('aria-valuenow')).toBe(
      '40',
    );
  });

  it.each([{ status: 'none' } as const, { status: 'queued' } as const])(
    'wear none while nothing moves ($status)',
    (state) => {
      server.state = state;

      render(<PlayerTitleActions item={movie([])} online onLeave={vi.fn()} />);

      expect(screen.queryByRole('progressbar', { hidden: true })).toBeNull();
    },
  );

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
