// @vitest-environment jsdom

import { createQueryClient } from '@kromatv/client/query';
import { Metadata } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { Sidebar } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type AppPlatform, AppPlatformContext } from '#app/shared/platform/app-platform';
import { testPlatform } from '#app/shared/platform/app-platform.fixture';
import { CinematicHero, type CinematicHeroProps } from './cinematic-hero.component';
import { movieEntry, rowsOf, showEntry, startedFilm } from './row-entry.fixture';
import { TURN_EVERY_MS } from './use-hero-pager.hook';

const client = createQueryClient({ baseUrl: 'https://nas.test' });

const heist = Metadata.parse({
  provider: 'tmdb',
  tmdbId: 1,
  title: null,
  overview: 'A crew of thieves plans one last score.',
  genres: ['Crime'],
  tmdbUrl: 'https://tmdb.test/1',
});

const HDR = { codec: 'hevc', width: 3840, height: 2160, hdr: true, bitDepth: 10 };
const heat = movieEntry('itm_1', 'Heat', { year: 1995, metadata: heist, video: HDR });
const twoTitles = rowsOf(heat, showEntry('shw_1', 'Andor'));

function draw(props: Partial<CinematicHeroProps> = {}, over: Partial<AppPlatform> = {}) {
  const shell = testPlatform({ client, ...over });
  return render(
    <I18nProvider locale="en">
      <Sidebar.Root>
        <AppPlatformContext value={shell}>
          <CinematicHero entries={twoTitles} title="Tonight" resumable={[]} inFront {...props} />
        </AppPlatformContext>
      </Sidebar.Root>
    </I18nProvider>,
  );
}

const heading = () => screen.getByRole('heading').textContent;
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  windowWidth(1440);
});
afterEach(cleanup);

describe('the cinematic hero', () => {
  it('heads the title in view under its note', () => {
    draw();

    expect(heading()).toBe('Heat');
    expect(screen.getByText('Tonight')).toBeTruthy();
  });

  it('writes the start of the synopsis under the title', () => {
    draw();

    expect(screen.getByText('A crew of thieves plans one last score.')).toBeTruthy();
  });

  it('writes the year and genres beside the quality badge', () => {
    draw();

    expect(screen.getByText('1995 · Crime')).toBeTruthy();
    expect(screen.getByText('HDR')).toBeTruthy();
  });

  it('plays a film, opens its page and keeps it on the list', () => {
    draw();

    expect(screen.getByRole('link', { name: 'Play' }).getAttribute('href')).toBe('/watch/itm_1');
    expect(screen.getByRole('link', { name: 'More info' }).getAttribute('href')).toBe(
      '/movie/itm_1',
    );
    expect(screen.getByRole('button', { name: 'Add to my list' })).toBeTruthy();
  });

  it('offers to resume a film the viewer started', () => {
    draw({ resumable: [startedFilm('itm_1', 60_000, 120_000)] });

    expect(screen.getByRole('link', { name: 'Resume' })).toBeTruthy();
  });

  it("opens a show's page from More info, with nothing to play", () => {
    draw({ entries: rowsOf(showEntry('shw_1', 'Andor')) });

    expect(screen.queryByRole('link', { name: 'Play' })).toBeNull();
    expect(screen.getByRole('link', { name: 'More info' }).getAttribute('href')).toBe(
      '/show/shw_1',
    );
  });

  it('says a title is on the list once it is', () => {
    draw({}, { MyList: ({ children }) => children({ inList: true, toggle: () => undefined }) });

    expect(screen.getByRole('button', { name: 'Remove from my list', pressed: true })).toBeTruthy();
  });

  it('lines up a thumbnail for each title, the one in view selected', () => {
    draw();

    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByRole('tab', { name: 'Show Heat', selected: true })).toBeTruthy();
  });

  it('turns to the title of the thumbnail pressed', () => {
    draw();

    fireEvent.click(screen.getByRole('tab', { name: 'Show Andor' }));

    expect(heading()).toBe('Andor');
  });

  it('turns one title on from Next', () => {
    draw();

    fireEvent.click(screen.getByRole('button', { name: 'Next title' }));

    expect(heading()).toBe('Andor');
  });

  it('turns back round to the last title from Previous', () => {
    draw({ entries: rowsOf(heat, showEntry('shw_1', 'Andor'), showEntry('shw_2', 'Severance')) });

    fireEvent.click(screen.getByRole('button', { name: 'Previous title' }));

    expect(heading()).toBe('Severance');
  });

  it('turns with the arrow keys while it holds the focus', () => {
    draw();

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Show Heat' }), { key: 'ArrowRight' });

    expect(heading()).toBe('Andor');
  });

  it('leaves every other key to the page', () => {
    draw();

    fireEvent.keyDown(screen.getByRole('tab', { name: 'Show Heat' }), { key: 'ArrowDown' });

    expect(heading()).toBe('Heat');
  });

  it('draws a single title with nothing to turn', () => {
    draw({ entries: rowsOf(heat) });

    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next title' })).toBeNull();
  });

  it("runs over the page's own side and top padding", () => {
    const pagePadding = { top: 36, side: { base: 16, md: 24, lg: 40, tv: 56 } };

    draw({}, { pagePadding });

    const stage = screen.getByLabelText('Tonight');
    expect(stage.style.marginLeft).toBe('-40px');
    expect(stage.style.marginTop).toBe('-36px');
  });
});

describe('the cinematic hero left alone', () => {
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

    expect(heading()).toBe('Andor');
  });

  it('stays on its title once paused', async () => {
    draw();

    fireEvent.click(screen.getByRole('button', { name: 'Pause the slideshow' }));
    await wait(TURN_EVERY_MS * 2);

    expect(heading()).toBe('Heat');
    expect(screen.getByRole('button', { name: 'Resume the slideshow' })).toBeTruthy();
  });

  it('stays on its title while the focus is inside it', async () => {
    draw();

    fireEvent.focusIn(screen.getByRole('tab', { name: 'Show Heat' }));
    await wait(TURN_EVERY_MS * 2);

    expect(heading()).toBe('Heat');
  });

  it('stays on its title while another page is in front', async () => {
    draw({ inFront: false });

    await wait(TURN_EVERY_MS * 2);

    expect(heading()).toBe('Heat');
  });
});
