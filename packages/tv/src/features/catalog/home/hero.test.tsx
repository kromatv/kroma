import type { MediaItem, Show } from '@kromatv/client/media';
import { Focusable } from '@kromatv/ui/kit';
import { onScreen, steer, wearsRing } from '@kromatv/ui/testing';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hero } from '#tv/features/catalog/home/hero.component';
import type { HeroSlide } from '#tv/features/catalog/home/hero-slides';
import { useHeroKeys } from '#tv/features/catalog/home/use-hero-keys.hook';
import { HERO_DWELL_MS, useHeroPager } from '#tv/features/catalog/home/use-hero-pager.hook';
import { mediaItem, metadata } from '#tv/shared/media.fixtures';

const reduceMotion = () =>
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
const keepMotion = () =>
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);

beforeEach(() => {
  keepMotion();
});

const film = (title: string, note: string | null = null): HeroSlide => ({
  entry: { type: 'movie', item: { id: `m:${title}`, title } as unknown as MediaItem },
  backdrop: `art:${title}`,
  badge: null,
  note,
});

const series = (title: string): HeroSlide => ({
  entry: { type: 'show', show: { id: `s:${title}`, title } as unknown as Show },
  backdrop: `art:${title}`,
  badge: null,
  note: null,
});

function mount(slides: HeroSlide[]) {
  const calls = { onPlay: vi.fn(), onSelectEntry: vi.fn() };
  render(
    onScreen(
      <>
        <Hero slides={slides} maskInset={104} {...calls} />
        <Focusable label="First row" />
      </>,
      { remote: true },
    ),
  );
  return calls;
}

const waits = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

const shown = (title: string) => screen.queryByText(title) !== null;

describe('Hero', () => {
  it('offers a film to play and to read about', () => {
    const big = film('Big Fish');
    const calls = mount([big]);

    fireEvent.click(screen.getByLabelText('Play'));
    fireEvent.click(screen.getByLabelText('More info'));

    expect(calls.onPlay).toHaveBeenCalledWith(big.entry.type === 'movie' && big.entry.item);
    expect(calls.onSelectEntry).toHaveBeenCalledWith(big.entry);
  });

  it('offers a series one way in, the page it plays from', () => {
    const silo = series('Silo');
    const calls = mount([silo]);

    fireEvent.click(screen.getByLabelText('More info'));

    expect(screen.queryByLabelText('Play')).toBeNull();
    expect(calls.onSelectEntry).toHaveBeenCalledWith(silo.entry);
  });

  it('says why an entry is there where the server gave a reason', () => {
    mount([film('Big Fish', 'For you · Fantasy')]);

    expect(screen.getByText('For you · Fantasy')).toBeTruthy();
    expect(screen.queryByText('Featured')).toBeNull();
  });

  it('calls an entry featured when the server gave no reason', () => {
    mount([film('Big Fish')]);

    expect(screen.getByText('Featured')).toBeTruthy();
  });

  it('says how good, how old and how sharp a film is, and what happens in it', () => {
    const item = mediaItem({
      title: 'Dune',
      year: 2021,
      metadata: metadata({
        rating: 8.04,
        ageRating: { label: '12', country: 'FR', borrowed: false },
        overview: 'Spice.',
      }),
    });
    mount([{ ...film('Dune'), entry: { type: 'movie', item }, badge: '4K HDR' }]);

    expect(screen.getByText('8.0★')).toBeTruthy();
    expect(screen.getByText('12', { exact: false })).toBeTruthy();
    expect(screen.getByText(/2021/)).toBeTruthy();
    expect(screen.getByText('4K HDR')).toBeTruthy();
    expect(screen.getByText('Spice.')).toBeTruthy();
  });

  it('draws no pager dots under a single entry', () => {
    mount([film('Big Fish')]);

    expect(screen.queryByRole('img', { name: /of/ })).toBeNull();
  });

  it('says which entry is shown out of how many', () => {
    mount([film('Big Fish'), series('Silo'), film('Dune')]);

    expect(screen.getByRole('img', { name: '1 of 3' }).children).toHaveLength(3);
  });

  it('is a spacer while there is nothing to feature', () => {
    mount([]);

    expect(screen.queryByLabelText('More info')).toBeNull();
  });
});

describe('paging the hero with the remote', () => {
  it('goes to the next entry on Right from its last button', async () => {
    mount([film('Big Fish'), series('Silo')]);

    await steer('ArrowRight');
    const stillOnTheFilm = shown('Big Fish');
    await steer('ArrowRight');

    expect(stillOnTheFilm).toBe(true);
    expect(shown('Silo')).toBe(true);
    expect(screen.getByRole('img', { name: '2 of 2' })).toBeTruthy();
  });

  it('goes to the previous entry on Left from its first button, round to the last', async () => {
    mount([film('Big Fish'), series('Silo'), film('Dune')]);

    await steer('ArrowLeft');

    expect(shown('Dune')).toBe(true);
  });

  it('keeps the focus on the primary button across a slide change', async () => {
    mount([film('Big Fish'), series('Silo')]);

    await steer('ArrowRight');
    await steer('ArrowRight');

    expect(wearsRing(screen.getByLabelText('More info'))).toBe(true);
  });

  it('leaves Left and Right to the navigator when there is one entry', async () => {
    mount([film('Big Fish')]);

    await steer('ArrowRight');
    await steer('ArrowRight');

    expect(wearsRing(screen.getByLabelText('More info'))).toBe(true);
  });
});

describe('the button of the hero that has the focus', () => {
  it('is the one it went to, even when the one it left says so after', () => {
    const { result } = renderHook(() => useHeroKeys([film('Big Fish'), series('Silo')]));

    act(() => result.current.holds('primary').onFocus());
    act(() => result.current.holds('secondary').onFocus());
    act(() => result.current.holds('primary').onBlur());
    act(() => {
      result.current.onKey('right');
    });

    expect(result.current.index).toBe(1);
  });
});

describe('the hero slideshow', () => {
  it('moves to the next entry by itself after a dwell with no press', async () => {
    vi.useFakeTimers();
    mount([film('Big Fish'), series('Silo')]);

    await waits(HERO_DWELL_MS - 1);
    const early = shown('Silo');
    await waits(1);

    expect(early).toBe(false);
    expect(shown('Silo')).toBe(true);
  });

  it('comes back round to the first entry after the last', async () => {
    vi.useFakeTimers();
    mount([film('Big Fish'), series('Silo')]);

    await waits(HERO_DWELL_MS);
    await waits(HERO_DWELL_MS);

    expect(shown('Big Fish')).toBe(true);
  });

  it('starts the dwell over when a button is pressed', async () => {
    vi.useFakeTimers();
    mount([film('Big Fish'), series('Silo')]);

    await waits(HERO_DWELL_MS - 1);
    await steer('ArrowRight');
    await waits(HERO_DWELL_MS - 1);

    expect(shown('Big Fish')).toBe(true);
  });

  it('stops for good once the viewer pages by hand', async () => {
    vi.useFakeTimers();
    mount([film('Big Fish'), series('Silo'), film('Dune')]);

    await steer('ArrowLeft');
    await waits(HERO_DWELL_MS * 3);

    expect(shown('Dune')).toBe(true);
  });

  it('gives way as its clip ends, until the viewer pages by hand', () => {
    const { result } = renderHook(() => useHeroPager({ count: 4, held: true }));

    act(() => result.current.clip.onEnd?.());
    const given = result.current.index;
    act(() => result.current.page(1));
    act(() => result.current.clip.onEnd?.());

    expect([given, result.current.index]).toEqual([1, 2]);
  });

  it('holds still while the focus is on a row below', async () => {
    vi.useFakeTimers();
    mount([film('Big Fish'), series('Silo')]);

    await steer('ArrowDown');
    await waits(HERO_DWELL_MS * 2);

    expect(wearsRing(screen.getByLabelText('First row'))).toBe(true);
    expect(shown('Big Fish')).toBe(true);
  });

  it('holds still for a viewer who asked for less motion', async () => {
    vi.useFakeTimers();
    reduceMotion();
    mount([film('Big Fish'), series('Silo')]);
    await waits(0);

    await waits(HERO_DWELL_MS * 2);

    expect(shown('Big Fish')).toBe(true);
  });
});
