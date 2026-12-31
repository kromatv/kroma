import { metadata } from '@kromatv/client/test';
import { windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppPlatform } from '#app/shared/platform/app-platform';
import type { HeroCarouselProps } from '../hero-carousel.component';
import { drawInShell } from '../home-shell.fixture';
import { movieEntry, rowsOf, showEntry, startedFilm } from '../row-entry.fixture';
import { TURN_EVERY_MS } from '../use-hero-pager.hook';
import { HomeOpening } from './home-opening.component';

const PHONE = 390;
const UPRIGHT_TABLET = 820;
const TABLET_ON_ITS_SIDE = 1180;
const WIDE = 1440;

const heat = movieEntry('itm_1', 'Heat', {
  year: 1995,
  metadata: metadata({ rating: 7.9, ageRating: { label: 'R', country: 'US', borrowed: true } }),
});
const andor = showEntry('shw_1', 'Andor');
const tonight = rowsOf(heat, andor, movieEntry('itm_2', 'Ronin'));

const draw = (props: Partial<HeroCarouselProps> = {}, over: Partial<AppPlatform> = {}) =>
  drawInShell(<HomeOpening entries={tonight} title="Tonight" resumable={[]} {...props} />, over);

const inView = () => screen.getByRole('tab', { selected: true }).getAttribute('aria-label');

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const turns = (times: number) =>
  Array.from({ length: times }).reduce<Promise<unknown>>(
    (before) => before.then(() => wait(TURN_EVERY_MS)),
    Promise.resolve(),
  );

const slideshow = () => screen.getByLabelText('Tonight');

const finger = (target: HTMLElement) => ({
  identifier: 0,
  target,
  clientX: 0,
  clientY: 0,
  pageX: 0,
  pageY: 0,
  force: 1,
});

const rest = (on: HTMLElement) =>
  fireEvent.touchStart(on, { touches: [finger(on)], changedTouches: [finger(on)] });

const lift = (from: HTMLElement) =>
  fireEvent.touchEnd(from, { touches: [], changedTouches: [finger(from)] });

beforeEach(() => {
  windowWidth(PHONE);
  vi.useFakeTimers();
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

describe("the home's opening", () => {
  it('says why its title is there, and its facts', () => {
    draw({ entries: [{ entry: heat, rank: 1, note: 'Because you like heists' }] });

    expect(screen.getByText('Because you like heists')).toBeTruthy();
    expect(screen.getByText('7.9★')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
  });

  it('turns by itself, and goes on from the last title to the first', async () => {
    draw();
    await wait(0);

    await turns(1);
    const second = inView();
    await turns(2);

    expect(second).toBe('Show Andor');
    expect(inView()).toBe('Show Heat');
  });

  it('stops turning at a press, and turns again at the next', async () => {
    draw();
    await wait(0);

    fireEvent.click(screen.getByRole('button', { name: 'Pause the slideshow' }));
    await turns(2);
    const paused = inView();
    fireEvent.click(screen.getByRole('button', { name: 'Resume the slideshow' }));
    await turns(1);

    expect(paused).toBe('Show Heat');
    expect(inView()).toBe('Show Andor');
  });

  it('waits under a finger', async () => {
    draw();
    await wait(0);

    rest(slideshow());
    await turns(2);
    const held = inView();
    lift(slideshow());
    await turns(1);

    expect(held).toBe('Show Heat');
    expect(inView()).toBe('Show Andor');
  });

  it('never turns by itself for someone who asked for less motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    draw();
    await wait(0);

    await turns(2);

    expect(inView()).toBe('Show Heat');
  });

  it('waits while another page is over the home', async () => {
    draw({}, { PageInFront: ({ children }) => children(false) });
    await wait(0);

    await turns(2);

    expect(inView()).toBe('Show Heat');
  });

  it('turns to the title of a bar, and with the arrows', () => {
    draw();

    fireEvent.click(screen.getByRole('tab', { name: 'Show Ronin' }));
    const pressed = inView();
    fireEvent.keyDown(slideshow(), { key: 'ArrowRight' });

    expect(pressed).toBe('Show Ronin');
    expect(inView()).toBe('Show Heat');
  });

  it('plays a film from where it was left, and opens a series', () => {
    const { unmount } = draw({ resumable: [startedFilm('itm_1', 600_000, 6_000_000)] });
    const film = screen.getByRole('link', { name: 'Resume' }).getAttribute('href');
    unmount();

    draw({ entries: rowsOf(andor) });

    expect(film).toBe('/watch/itm_1');
    expect(screen.getByRole('link', { name: 'Play' }).getAttribute('href')).toBe('/show/shw_1');
  });

  it("opens the title's page from its picture and from its button", () => {
    const openTitle = vi.fn();
    draw({}, { openTitle });

    fireEvent.click(document.querySelector('[aria-hidden="true"][tabindex="-1"]') ?? document.body);

    expect(openTitle).toHaveBeenCalledExactlyOnceWith({ type: 'movie', id: 'itm_1' });
    expect(screen.getByRole('link', { name: 'More info, Heat' }).getAttribute('href')).toBe(
      '/movie/itm_1',
    );
  });

  it('shows a small picture of each title where there is room', () => {
    windowWidth(WIDE);

    draw();

    expect(screen.getAllByRole('tab').every((tab) => tab.querySelector('img'))).toBe(true);
  });

  it('leaves the pictures out on an upright tablet, too narrow to make them out', () => {
    windowWidth(UPRIGHT_TABLET);

    draw();

    expect(screen.getAllByRole('tab').some((tab) => tab.querySelector('img'))).toBe(false);
  });

  it.each([
    { width: PHONE, grows: '1' },
    { width: TABLET_ON_ITS_SIDE, grows: '0' },
    { width: WIDE, grows: '0' },
  ])(
    'gives Play the whole line only where nothing stands beside it, at $width px',
    ({ width, grows }) => {
      windowWidth(width);

      draw();

      const play = screen.getByRole('link', { name: 'Play' });
      expect(getComputedStyle(play).flexGrow).toBe(grows);
    },
  );

  it('draws nothing to press when it has no title', () => {
    draw({ entries: [] });

    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
  });
});
