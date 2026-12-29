import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#tv/shared/media.fixtures';
import { createAhead } from '#tv/shared/navigation/ahead';
import type { TvRoute } from '#tv/shared/navigation/router';

const FILMS: TvRoute = { name: 'grid', params: { kind: 'films' } };
const GENRES: TvRoute = { name: 'genres', params: undefined };
const DUNE: TvRoute = { name: 'movie', params: { item: mediaItem({ id: 'dune' }) } };

const DUNE_WHOLE: TvRoute = {
  name: 'movie',
  params: { item: mediaItem({ id: 'dune', title: 'Dune, with its cast' }) },
};

const make = vi.fn<(route: TvRoute) => void>();
const fill = vi.fn<(route: TvRoute) => void>();
const SCREENS = { make, fill };

beforeEach(() => {
  vi.useFakeTimers();
  make.mockClear();
  fill.mockClear();
});

describe('the screen a viewer may open next', () => {
  it('is made once they rest on what opens it, and only the last one asked for', () => {
    const { expect: expects } = createAhead(SCREENS);

    expects(FILMS);
    vi.advanceTimersByTime(399);
    expects(GENRES);
    vi.advanceTimersByTime(399);

    expect(make).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(make.mock.calls).toEqual([[GENRES]]);
  });

  it('waits for a title too, then both are made', () => {
    const ahead = createAhead(SCREENS);

    ahead.expect(FILMS);
    vi.advanceTimersByTime(399);
    ahead.expect(DUNE);
    vi.advanceTimersByTime(399);

    expect(make).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(make.mock.calls).toEqual([[FILMS], [DUNE]]);
  });

  it('is made once, even when they rest again', () => {
    const ahead = createAhead(SCREENS);
    ahead.expect(FILMS);
    vi.runAllTimers();

    ahead.expect(DUNE);
    vi.runAllTimers();

    expect(make.mock.calls).toEqual([[FILMS], [DUNE]]);
  });

  it('is not made once they went somewhere', () => {
    const ahead = createAhead(SCREENS);

    ahead.expect(FILMS);
    ahead.forget();
    vi.runAllTimers();
    ahead.expect(DUNE);
    vi.runAllTimers();

    expect(make.mock.calls).toEqual([[DUNE]]);
  });

  it('is not made for a control the ring crossed as another screen came in front', () => {
    const ahead = createAhead(SCREENS);
    ahead.front('home#0');

    ahead.expect(FILMS);
    ahead.front('home#0');
    vi.advanceTimersByTime(399);
    ahead.front('movie:a#1');
    vi.runAllTimers();

    expect(make).not.toHaveBeenCalled();
  });
});

const rest = async (whole: () => Promise<TvRoute>) => {
  createAhead(SCREENS).expect(DUNE, whole);
  await vi.advanceTimersByTimeAsync(400);
};

describe('what the server says of the title they rest on', () => {
  it('is asked once they rest, and given to the screen made meanwhile', async () => {
    const whole = vi.fn(async () => DUNE_WHOLE);
    const ahead = createAhead(SCREENS);

    ahead.expect(DUNE, whole);
    await vi.advanceTimersByTimeAsync(399);
    const askedBefore = whole.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);

    expect(askedBefore).toBe(0);
    expect(make.mock.calls).toEqual([[DUNE]]);
    expect(fill.mock.calls).toEqual([[DUNE_WHOLE]]);
  });

  it('is kept a minute, then asked again by the screen that opens', async () => {
    await rest(async () => DUNE_WHOLE);

    await vi.advanceTimersByTimeAsync(59_999);
    const keptFor = fill.mock.calls.length;
    await vi.advanceTimersByTimeAsync(1);

    expect(keptFor).toBe(1);
    expect(fill.mock.calls).toEqual([[DUNE_WHOLE], [DUNE]]);
  });

  it('is kept a minute from the last time it was said', async () => {
    const ahead = createAhead(SCREENS);
    const whole = async () => DUNE_WHOLE;
    ahead.expect(DUNE, whole);
    await vi.advanceTimersByTimeAsync(50_000);

    ahead.expect(DUNE, whole);
    await vi.advanceTimersByTimeAsync(50_000);

    expect(fill.mock.calls).toEqual([[DUNE_WHOLE], [DUNE_WHOLE]]);
  });

  it('is left to the screen that opens when the server cannot say', async () => {
    await rest(() => Promise.reject(new Error('gone')));

    expect(make).toHaveBeenCalledWith(DUNE);
    expect(fill).not.toHaveBeenCalled();
  });
});
