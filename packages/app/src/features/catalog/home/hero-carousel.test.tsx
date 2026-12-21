// @vitest-environment jsdom

import { createQueryClient } from '@kromatv/client/query';
import { I18nProvider } from '@kromatv/ui';
import { Sidebar } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AppPlatform, AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import { HeroCarousel, type HeroCarouselProps, HeroSkeleton } from './hero-carousel.component';
import { movieEntry, rowsOf, showEntry, startedFilm } from './row-entry.fixture';
import { TURN_EVERY_MS } from './use-hero-pager.hook';

const PHONE_WIDTH = 390;
const REGULAR_WIDTH = 1440;
const client = createQueryClient({ baseUrl: 'https://nas.test' });
const scroll = vi.fn();
const turns = () => scroll.mock.calls.filter(([to]) => to.behavior === 'smooth');
const twoTitles = rowsOf(movieEntry('itm_1', 'Heat'), showEntry('shw_1', 'Andor'));

function inShell(ui: ReactElement, over: Partial<AppPlatform> = {}) {
  const shell = testPlatform({ client, ...over });
  return render(
    <I18nProvider locale="en">
      <Sidebar.Root>
        <AppPlatformContext value={shell}>{ui}</AppPlatformContext>
      </Sidebar.Root>
    </I18nProvider>,
  );
}

function draw(props: Partial<HeroCarouselProps> = {}, over: Partial<AppPlatform> = {}) {
  return inShell(
    <HeroCarousel entries={twoTitles} title="Tonight" resumable={[]} {...props} />,
    over,
  );
}

const pagerOf = () => {
  const pager = screen.getByRole('tablist').parentElement?.previousElementSibling;
  if (!(pager instanceof HTMLElement)) {
    throw new Error('the pager is not drawn before the row of its dots');
  }
  return pager;
};

const heldFrame = (container: HTMLElement) => {
  const frame = container.querySelector('[aria-hidden="true"]');
  if (!(frame instanceof HTMLElement)) {
    throw new Error('no frame is held');
  }
  return frame;
};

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

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  windowWidth(PHONE_WIDTH);
  Object.defineProperty(Element.prototype, 'scroll', { configurable: true, value: scroll });
});
afterEach(() => {
  cleanup();
  scroll.mockReset();
  Reflect.deleteProperty(Element.prototype, 'scroll');
});

describe('a hero', () => {
  it('pages its titles one at a time, each under its note', () => {
    draw({
      entries: [
        { entry: movieEntry('itm_1', 'Heat'), rank: 1, note: 'Trending' },
        { entry: showEntry('shw_1', 'Andor'), rank: 2, note: null },
      ],
    });

    expect(screen.getByText('Trending')).toBeTruthy();
    expect(screen.getByText('Tonight')).toBeTruthy();
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByRole('tab', { name: 'Show Heat', selected: true })).toBeTruthy();
  });

  it('draws a single title without dots or a pause', () => {
    draw({ entries: rowsOf(movieEntry('itm_1', 'Heat')) });

    expect(screen.getByText('Heat')).toBeTruthy();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Pause the slideshow' })).toBeNull();
  });

  it('offers a pause at the end of its dots', () => {
    draw();

    const pause = screen.getByRole('button', { name: 'Pause the slideshow' });

    expect(pause.parentElement?.contains(screen.getByRole('tablist'))).toBe(true);
  });

  it('offers to resume a film the viewer started', () => {
    const resumable = [startedFilm('itm_1', 60_000, 120_000)];

    draw({ entries: rowsOf(movieEntry('itm_1', 'Heat')), resumable });

    expect(screen.getByRole('link', { name: 'Resume' })).toBeTruthy();
  });

  it('marks the page a swipe lands on', () => {
    draw();

    const pager = pagerOf();
    pager.scrollLeft = PHONE_WIDTH;
    fireEvent.scroll(pager);

    expect(screen.getByRole('tab', { name: 'Show Andor', selected: true })).toBeTruthy();
  });

  it('turns to the page of the dot that is pressed', () => {
    draw();

    fireEvent.click(screen.getByRole('tab', { name: 'Show Andor' }));

    expect(turns()).toEqual([[{ top: 0, left: PHONE_WIDTH, behavior: 'smooth' }]]);
  });
});

describe('a hero left alone', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('turns to its next title', async () => {
    draw();

    await wait(TURN_EVERY_MS);

    expect(turns()).toEqual([[{ top: 0, left: PHONE_WIDTH, behavior: 'smooth' }]]);
  });

  it('stays on its page while a finger rests on it', async () => {
    draw();

    rest(screen.getByText('Heat'));
    await wait(TURN_EVERY_MS * 4);

    expect(turns()).toEqual([]);
  });

  it('turns again once the finger lifts', async () => {
    draw();
    rest(screen.getByText('Heat'));
    await wait(TURN_EVERY_MS * 4);

    lift(screen.getByText('Heat'));
    await wait(TURN_EVERY_MS);

    expect(turns()).toHaveLength(1);
  });

  it('stays on its page while the focus is inside it', async () => {
    draw();

    fireEvent.focusIn(screen.getByRole('tab', { name: 'Show Heat' }));
    await wait(TURN_EVERY_MS * 2);

    expect(turns()).toEqual([]);
  });

  it('stays on its page once paused', async () => {
    draw();

    fireEvent.click(screen.getByRole('button', { name: 'Pause the slideshow' }));
    await wait(TURN_EVERY_MS * 2);

    expect(turns()).toEqual([]);
  });

  it('turns again once resumed', async () => {
    draw();
    fireEvent.click(screen.getByRole('button', { name: 'Pause the slideshow' }));

    fireEvent.click(screen.getByRole('button', { name: 'Resume the slideshow' }));
    await wait(TURN_EVERY_MS);

    expect(turns()).toHaveLength(1);
  });

  it('stays on its page while another page is in front', async () => {
    draw({}, { PageInFront: ({ children }) => children(false) });

    await wait(TURN_EVERY_MS * 2);

    expect(turns()).toEqual([]);
  });

  it('never turns where the system asks for less motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

    draw();
    await act(async () => undefined);
    await wait(TURN_EVERY_MS * 2);

    expect(turns()).toEqual([]);
  });
});

describe('the hero at the width of its page', () => {
  it('draws the cinematic hero on a regular page', () => {
    windowWidth(REGULAR_WIDTH);

    draw();

    expect(screen.getByRole('button', { name: 'Next title' })).toBeTruthy();
    expect(screen.getAllByRole('heading')).toHaveLength(1);
  });

  it('holds the billboard frame on a compact page while the home is on its way', () => {
    const { container } = inShell(<HeroSkeleton />);

    expect(heldFrame(container).style.minHeight).toBe('');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('holds a cinematic frame at least 420 tall on a regular page while the home is on its way', () => {
    windowWidth(REGULAR_WIDTH);

    const { container } = inShell(<HeroSkeleton />);

    expect(Number.parseFloat(heldFrame(container).style.minHeight)).toBeGreaterThanOrEqual(420);
  });
});
