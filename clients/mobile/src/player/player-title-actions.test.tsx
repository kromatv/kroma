// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { episodeOf, movie } from '#mobile/lib/downloads/media-item.fixture';

const choose = vi.hoisted(() => vi.fn());

vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/downloads', () => ({
  useDownloads: () => ({ choose, stateFor: () => ({ status: 'none' }), canDownload: () => true }),
}));

const { PlayerTitleActions } = await import('./player-title-actions.component');

function pills(): (string | null)[] {
  return screen.queryAllByRole('button').map((pill) => pill.textContent);
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('the pills under the title in the player', () => {
  it('offer an episode for download and the way to its series', () => {
    render(<PlayerTitleActions item={episodeOf('show_1')} online onLeave={vi.fn()} />);

    expect(pills()).toEqual(['offline.download', 'content.openShow']);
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

  it('offer a film nothing but its download', () => {
    render(<PlayerTitleActions item={movie([])} online onLeave={vi.fn()} />);

    expect(pills()).toEqual(['offline.download']);
  });

  it('stay away while a downloaded file plays offline', () => {
    render(<PlayerTitleActions item={episodeOf('show_1')} online={false} onLeave={vi.fn()} />);

    expect(pills()).toEqual([]);
  });
});
