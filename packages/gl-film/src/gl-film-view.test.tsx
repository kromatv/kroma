import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FILM } from './film.fixture';
import type { Heard } from './player';
import type { GlFilmViewProps } from './view-props';

const mocks = vi.hoisted(() => ({ openPlayer: vi.fn() }));

vi.mock('./player', () => mocks);

const { GlFilmView } = await import('./gl-film-view.component');

function open(props: Partial<GlFilmViewProps> = {}) {
  const player = { play: vi.fn(), letEnd: vi.fn(), close: vi.fn() };
  mocks.openPlayer.mockReturnValue(player);
  const view = (more: Partial<GlFilmViewProps>) => (
    <GlFilmView film={FILM} begun={null} mayEnd={false} {...props} {...more} />
  );
  const { rerender, unmount } = render(view({}));
  const heard: Heard = mocks.openPlayer.mock.lastCall?.[2];
  return { player, heard, unmount, show: (more: Partial<GlFilmViewProps>) => rerender(view(more)) };
}

beforeEach(() => {
  mocks.openPlayer.mockReset();
  vi.useFakeTimers();
  vi.setSystemTime(100_000);
});

describe('a film in a page', () => {
  it('stands still until it begins, then plays from when it did', () => {
    const { player, show } = open();
    const before = player.play.mock.calls.length;

    show({ begun: Date.now() - 1500 });

    expect(before).toBe(0);
    expect(player.play).toHaveBeenLastCalledWith(performance.now() - 1500);
  });

  it('may end when it is told', () => {
    const { player, show } = open({ begun: 99_000 });
    const before = player.letEnd.mock.calls.length;

    show({ mayEnd: true });

    expect(before).toBe(0);
    expect(player.letEnd).toHaveBeenCalledOnce();
  });

  it('goes on where it was when the film is drawn anew for another shape of screen', () => {
    const { player, show } = open({ begun: 99_000, mayEnd: true });
    player.play.mockClear();
    player.letEnd.mockClear();

    show({ film: { ...FILM } });

    expect(player.close).toHaveBeenCalledOnce();
    expect(player.play).toHaveBeenCalledWith(performance.now() - 1000);
    expect(player.letEnd).toHaveBeenCalledOnce();
  });

  it('passes on what the player tells', () => {
    const told = { onReady: vi.fn(), onEnd: vi.fn(), onFail: vi.fn() };
    const { heard } = open(told);

    heard.isReady();
    heard.isOver();
    heard.isLost();

    expect(told.onReady).toHaveBeenCalledOnce();
    expect(told.onEnd).toHaveBeenCalledOnce();
    expect(told.onFail).toHaveBeenCalledOnce();
  });

  it('closes the player when it goes', () => {
    const { player, unmount } = open();

    unmount();

    expect(player.close).toHaveBeenCalledOnce();
  });
});
