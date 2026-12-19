// @vitest-environment jsdom

import { MediaItem, type ProgressEntry } from '@kromatv/client/media';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MenuTitle } from '#mobile/components/title-menu/quick-actions.hook';
import type { PhoneTitleMenuProps } from '#mobile/components/title-menu/title-menu-props';

const held = vi.hoisted((): { titles: MenuTitle[] } => ({ titles: [] }));
const play = vi.hoisted(() => vi.fn());

vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ title, children }: Readonly<PhoneTitleMenuProps>) => {
    held.titles.push(title);
    return children(undefined);
  },
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ media: { artwork: { backdropFor: () => 'https://art.test/still.jpg' } } }),
}));
vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play }) }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => (key: string) => key }));
vi.mock('#mobile/lib/downloads', () => ({ useDownloads: vi.fn() }));
vi.mock('./download-button.component', () => ({ DownloadButton: () => null }));
vi.mock('./fade-image.component', () => ({ FadeImage: () => null }));
vi.mock('./progress-ring.component', () => ({ ProgressRing: () => null }));

const { EpisodeRow } = await import('./show-episodes.component');

afterEach(() => {
  cleanup();
  held.titles.length = 0;
  play.mockReset();
});

function episode(fields: Partial<MediaItem> = {}): MediaItem {
  return {
    ...MediaItem.parse({
      id: 'itm_3',
      title: 'Severance',
      kind: 'episode',
      year: null,
      library: 'lib',
      video: null,
      addedAt: '2026-01-01T00:00:00Z',
      metadata: null,
      showId: 'shw_1',
      showTitle: 'Severance',
      season: 1,
      episode: 3,
      episodeEnd: null,
      episodeTitle: 'In Perpetuity',
      container: 'mkv',
      durationMs: 3_000_000,
      relPath: null,
      audio: null,
      audioTracks: [],
      subtitles: [],
      files: [],
    }),
    ...fields,
  };
}

const halfway: ProgressEntry = {
  itemId: episode().id,
  positionMs: 1_500_000,
  durationMs: 3_000_000,
  updatedAt: '2026-12-19T00:00:00Z',
};

describe('an episode row on its show page', () => {
  it('names the episode by its number and title, with its overview', () => {
    const overview = 'Mark finds a door.';
    const metadata = {
      provider: 'tmdb',
      tmdbId: 1,
      title: null,
      overview,
      genres: [],
      tmdbUrl: '',
    };

    render(<EpisodeRow episode={episode({ metadata })} progress={undefined} watched={false} />);

    expect(screen.getByText('3. In Perpetuity')).toBeTruthy();
    expect(screen.getByText(overview)).toBeTruthy();
  });

  it('falls back to the title when the episode has no number or name of its own', () => {
    render(
      <EpisodeRow
        episode={episode({ episode: null, episodeTitle: null, durationMs: null })}
        progress={undefined}
        watched={false}
      />,
    );

    expect(screen.getByText('Severance')).toBeTruthy();
  });

  it('fills its bar to the share already watched', () => {
    const { container } = render(
      <EpisodeRow episode={episode()} progress={halfway} watched={true} />,
    );

    expect(container.innerHTML).toContain('width: 50%');
  });

  it('draws no bar when nothing was watched yet', () => {
    const { container } = render(
      <EpisodeRow episode={episode()} progress={{ ...halfway, positionMs: 0 }} watched={false} />,
    );

    expect(container.innerHTML).not.toContain('width: 0%');
  });

  it('plays the episode on a tap', () => {
    render(<EpisodeRow episode={episode()} progress={undefined} watched={false} />);

    fireEvent.click(screen.getByText('3. In Perpetuity'));

    expect(play).toHaveBeenCalledWith('itm_3');
  });

  it('hands its long press the episode it stands for', () => {
    const item = episode();

    render(<EpisodeRow episode={item} progress={undefined} watched={false} />);

    expect(held.titles).toEqual([{ kind: 'episode', item }]);
  });
});
