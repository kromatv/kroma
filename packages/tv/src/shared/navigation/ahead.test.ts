import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#tv/shared/media.fixtures';
import { createAhead } from '#tv/shared/navigation/ahead';
import type { TvRoute } from '#tv/shared/navigation/router';

const FILMS: TvRoute = { name: 'grid', params: { kind: 'films' } };
const GENRES: TvRoute = { name: 'genres', params: undefined };
const DUNE: TvRoute = { name: 'movie', params: { item: mediaItem({ id: 'dune' }) } };

const make = vi.fn<(route: TvRoute) => void>();

beforeEach(() => {
  vi.useFakeTimers();
  make.mockClear();
});

describe('the screen a viewer may open next', () => {
  it('is made once they rest on what opens it, and only the last one asked for', () => {
    const { expect: expects } = createAhead(make);

    expects(FILMS);
    vi.advanceTimersByTime(399);
    expects(GENRES);
    vi.advanceTimersByTime(399);

    expect(make).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(make.mock.calls).toEqual([[GENRES]]);
  });

  it('waits for a title too, then both are made', () => {
    const ahead = createAhead(make);

    ahead.expect(FILMS);
    vi.advanceTimersByTime(399);
    ahead.expect(DUNE);
    vi.advanceTimersByTime(399);

    expect(make).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(make.mock.calls).toEqual([[FILMS], [DUNE]]);
  });

  it('is made once, even when they rest again', () => {
    const ahead = createAhead(make);
    ahead.expect(FILMS);
    vi.runAllTimers();

    ahead.expect(DUNE);
    vi.runAllTimers();

    expect(make.mock.calls).toEqual([[FILMS], [DUNE]]);
  });

  it('is not made once they went somewhere', () => {
    const ahead = createAhead(make);

    ahead.expect(FILMS);
    ahead.forget();
    vi.runAllTimers();
    ahead.expect(DUNE);
    vi.runAllTimers();

    expect(make.mock.calls).toEqual([[DUNE]]);
  });

  it('is not made for a control the ring crossed as another screen came in front', () => {
    const ahead = createAhead(make);
    ahead.front('home#0');

    ahead.expect(FILMS);
    ahead.front('home#0');
    vi.advanceTimersByTime(399);
    ahead.front('movie:a#1');
    vi.runAllTimers();

    expect(make).not.toHaveBeenCalled();
  });
});
