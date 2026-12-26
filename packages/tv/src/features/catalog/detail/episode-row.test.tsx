import type { MediaItem } from '@kromatv/client/media';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { mediaItem, metadata } from '#tv/shared/media.fixtures';
import { openCatalog, pick } from '#tv/features/catalog/catalog-stage.fixture';
import { cutText, seenText } from '#tv/features/catalog/long-text.fixture';
import { EpisodeRow } from '#tv/features/catalog/detail/episode-row.component';

const RECAP = 'Jack wakes in the jungle and finds the other survivors.';
const PILOT = mediaItem({
  id: 'ep1',
  title: 'Lost',
  episodeTitle: 'Pilot',
  season: 1,
  episode: 1,
  durationMs: 45 * 60_000,
  metadata: metadata({ overview: RECAP }),
});

const actions = { onPlay: vi.fn(), onToggleWatched: vi.fn(), onReport: vi.fn(), onRead: vi.fn() };

interface Row {
  episode?: MediaItem;
  watched?: boolean;
  progress?: number | null;
}

const open = ({ episode = PILOT, watched = false, progress = null }: Row = {}) => {
  const Screen = () => (
    <EpisodeRow episode={episode} still={null} watched={watched} progress={progress} {...actions} />
  );
  return openCatalog({ screens: { home: Screen } }, (nav) => nav.go('home'));
};

describe('what an episode’s row says', () => {
  it('shows the recap next to the still, with the number and runtime as chips on it', async () => {
    await open();

    expect(screen.getByText('Pilot')).toBeTruthy();
    expect(seenText(RECAP)).toBeTruthy();
    expect(screen.getByText('Episode 1')).toBeTruthy();
    expect(screen.getByText('45min')).toBeTruthy();
    expect(screen.getByText(/ends at/)).toBeTruthy();
  });

  it('leaves out what is not known of the episode', async () => {
    const episode = mediaItem({ id: 'ep2', title: 'Lost, special' });

    await open({ episode });

    expect(screen.getByText('Lost, special')).toBeTruthy();
    expect(screen.queryByText(/^Episode/)).toBeNull();
    expect(screen.queryByText(/ends at/)).toBeNull();
  });

  it('turns the toggle into "Watched" once the episode is seen, and says so in a badge', async () => {
    await open({ watched: true, progress: 40 });

    expect(screen.getAllByText('Watched')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Watched' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(screen.getByText('Play')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('offers Resume instead of Play for an episode midway, with how far it is', async () => {
    await open({ progress: 40 });

    expect(screen.getByText('Resume')).toBeTruthy();
    expect(screen.getByText('In progress')).toBeTruthy();
    expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40');
  });
});

describe('the buttons of an episode’s row', () => {
  it.each([
    ['Play', actions.onPlay],
    ['Mark as watched', actions.onToggleWatched],
    ['Report', actions.onReport],
  ])('does what %s says', async (name, done) => {
    await open();

    await pick(name);

    expect(done).toHaveBeenCalledOnce();
  });

  it('offers to read a recap the row cuts', async () => {
    await open();
    cutText(RECAP);

    await pick('Read more');

    expect(actions.onRead).toHaveBeenCalledOnce();
  });

  it('offers nothing to read for a recap the row shows whole', async () => {
    await open();

    expect(screen.queryByRole('button', { name: 'Read more' })).toBeNull();
  });
});
