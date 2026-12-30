import type { FlagValues } from '@kromatv/client/flags';
import { ShowId } from '@kromatv/client/media';
import { createInputTestHost } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { describe, expect, it, vi } from 'vitest';
import { homeOnScreen } from '#tv/features/catalog/home/home.fixtures';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { TitlePeek } from '#tv/features/catalog/title-peek.component';
import { mediaCard, mediaItem, metadata, show } from '#tv/shared/media.fixtures';

const host = createInputTestHost();
const run = vi.hoisted(() => vi.fn());

vi.mock('#tv/features/catalog/use-title-actions.hook', () => ({
  useTitleActions: () => [
    { id: 'play', icon: 'play', label: 'Play', run: () => run('play') },
    { id: 'list', icon: 'plus', label: 'Add to my list', run: () => run('list') },
  ],
}));

const DUNE: HeldTitle = {
  kind: 'movie',
  item: mediaCard({
    id: 'm1',
    title: 'Dune',
    year: 2021,
    metadata: metadata({ overview: 'A gifted young man travels to a desert planet.' }),
  }),
};
const HOLSTON = mediaItem({
  id: 'e2',
  title: 'Holston',
  kind: 'episode',
  showTitle: 'Silo',
  season: 1,
  episode: 2,
});

const EPISODE: HeldTitle = {
  kind: 'episode',
  item: { ...HOLSTON, showId: ShowId.parse('s1') },
};

const LOOKED_AT_MS = 2000;

function peek(title: HeldTitle, flags: FlagValues = {}) {
  const onClose = vi.fn();
  const held = <TitlePeek title={title} open onClose={onClose} />;
  host.render(homeOnScreen(held, { newTv: true, ...flags }).drawn);
  return onClose;
}

async function clipOf(title: HeldTitle) {
  const film = HTMLMediaElement.prototype;
  vi.spyOn(film, 'play').mockResolvedValue();
  vi.spyOn(film, 'pause').mockImplementation(() => {});
  vi.spyOn(film, 'load').mockImplementation(() => {});
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  peek(title, { previewClips: true });
  await act(async () => void (await vi.advanceTimersByTimeAsync(LOOKED_AT_MS)));
  return document.querySelector('video')?.getAttribute('src');
}

describe('a title held on a television', () => {
  it('says what it is and what it is about, and offers its actions, play first', () => {
    peek(DUNE);

    expect(screen.getByRole('dialog', { name: 'Dune' })).toBeTruthy();
    expect(screen.getByText('A gifted young man travels to a desert planet.')).toBeTruthy();
    expect(screen.getAllByRole('button').map((row) => row.textContent)).toEqual([
      'Play',
      'Add to my list',
    ]);
  });

  it.each([
    ['Play', 'play'],
    ['Add to my list', 'list'],
  ])('closes, then does what was asked, on %s', (label, id) => {
    const onClose = peek(DUNE);

    fireEvent.click(screen.getByText(label));

    expect(onClose).toHaveBeenCalledOnce();
    expect(run).toHaveBeenLastCalledWith(id);
  });

  it('says which series an episode is from, and where in it', () => {
    peek({ kind: 'episode', item: HOLSTON });

    expect(screen.getByText('Silo · S01E02')).toBeTruthy();
  });

  it('draws how far a title being watched is', () => {
    peek({ kind: 'resume', item: HOLSTON, progress: 0.4 });

    expect(screen.getByRole('progressbar', { name: '40% watched' })).toBeTruthy();
  });

  it('shows a series with its own name', () => {
    peek({ kind: 'show', item: show({ id: 's1', title: 'Silo' }) });

    expect(screen.getByRole('dialog', { name: 'Silo' })).toBeTruthy();
    expect(screen.queryByText(/S01E02/)).toBeNull();
  });

  it.each([
    ['a film, its own', DUNE, 'film:m1'],
    ['an episode, the one of its series', EPISODE, 'show:s1'],
  ])('plays a clip behind it: for %s', async (_, title, clip) => {
    expect(await clipOf(title)).toBe(clip);
  });
});
