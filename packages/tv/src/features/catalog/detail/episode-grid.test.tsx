import { FocusScroll } from '@kromatv/ui/kit';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { scrollByHand } from '#tv/shared/hand-scroll.fixture';
import { mediaItem } from '#tv/shared/media.fixtures';
import { openCatalog, pick, remote, walk } from '#tv/features/catalog/catalog-stage.fixture';
import { EpisodeGrid } from '#tv/features/catalog/detail/episode-grid.component';

const EPISODES = Array.from({ length: 20 }, (_, at) =>
  mediaItem({ id: `e${at + 1}`, title: `Chapter ${at + 1}`, season: 1, episode: at + 1 }),
);
const [FIRST, SECOND] = EPISODES;

const asked = { play: vi.fn(), toggle: vi.fn(), report: vi.fn(), read: vi.fn() };

const SeasonScreen = () => (
  <EpisodeGrid
    episodes={EPISODES}
    stillFor={() => null}
    isWatched={(id) => id === SECOND?.id}
    progressOf={(id) => (id === FIRST?.id ? 40 : null)}
    onPlay={asked.play}
    onToggleWatched={asked.toggle}
    onReport={asked.report}
    onRead={asked.read}
  />
);

const open = () => openCatalog({ screens: { home: SeasonScreen } }, (nav) => nav.go('home'));

const PLAY_DISCS = '.tabler-icon-player-play-filled[fill*="accent-ink"]';
const litDiscs = () => document.querySelectorAll(PLAY_DISCS).length;

const SeasonPage = () => (
  <FocusScroll>
    <SeasonScreen />
  </FocusScroll>
);

describe('the episodes of a season', () => {
  it('are walked button by button across and line by line down', async () => {
    await open();

    const stops = await walk(['ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowDown']);

    expect(stops).toEqual(['Resume', 'Mark as watched', 'Report', 'Report']);
  });

  it('light up the still of the episode whose play button has the focus', async () => {
    await open();
    await remote('ArrowDown');
    const onPlay = litDiscs();

    await remote('ArrowRight');

    expect(onPlay).toBe(litDiscs() + 1);
  });

  it('mount more as the focus nears the last one drawn', async () => {
    await open();
    const drawn = screen.queryByText('Chapter 12');

    await walk(Array.from({ length: 8 }, () => 'ArrowDown'));

    expect(drawn).toBeNull();
    expect(screen.getByText('Chapter 12')).toBeTruthy();
  });

  it('mount more as a hand scrolls down to the last one drawn', async () => {
    await openCatalog({ screens: { home: SeasonPage } }, (nav) => nav.go('home'));
    const drawn = screen.queryByText('Chapter 12');

    await scrollByHand('Chapter 1', 40);

    expect(drawn).toBeNull();
    expect(screen.getByText('Chapter 12')).toBeTruthy();
  });

  it('hand over the episode whose button is pressed', async () => {
    await open();

    await pick('Resume');
    await pick('Watched');

    expect(asked.play).toHaveBeenCalledWith(FIRST);
    expect(asked.toggle).toHaveBeenCalledWith(SECOND?.id);
  });
});
