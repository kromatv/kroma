import type { SectionLayout } from '@kromatv/client/media';
import { metadata } from '@kromatv/client/test';
import { SHAPED_LAYOUTS } from '@kromatv/core';
import { Text } from '@kromatv/ui/kit';
import { declared, sizedBy, windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { Dimensions } from 'react-native';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppPlatform, TitleMenuProps } from '#app/shared/platform/app-platform';
import { recordingLifts } from '#app/shared/platform/app-platform.fixture';
import { drawInShell } from '../home-shell.fixture';
import type { RowEntry, ShapedSection } from '../row-entry';
import { movieEntry, rowsOf, showEntry } from '../row-entry.fixture';
import { SectionShape } from './section-shape.component';

const PHONE = 390;
const WIDE = 1440;

const heat = movieEntry('itm_heat', 'Heat', {
  year: 1995,
  durationMs: 10_200_000,
  metadata: metadata({ tagline: 'A Los Angeles crime saga', rating: 7.9 }),
});
const ronin = movieEntry('itm_ronin', 'Ronin', { year: 1998, durationMs: 7_320_000 });
const andor = showEntry('shw_andor', 'Andor');

function section(over: Partial<ShapedSection> = {}): ShapedSection {
  return { title: 'Tonight', reason: 'Picked', lead: null, entries: rowsOf(heat, ronin), ...over };
}

function draw(
  layout: SectionLayout,
  over: Partial<ShapedSection> = {},
  shell: Partial<AppPlatform> = {},
) {
  const shown = section(over);
  return drawInShell(
    <SectionShape
      {...shown}
      layout={layout}
      renderHeading={(line) => <Text>{`${shown.title}: ${line ?? shown.reason}`}</Text>}
    >
      <Text>a plain row</Text>
    </SectionShape>,
    shell,
  );
}

const names = () => screen.getAllByRole('link').map((link) => link.getAttribute('aria-label'));

const headings = () => screen.queryAllByRole('heading', { level: 2 }).map((one) => one.textContent);

const isLaidOver = (name: string) =>
  declared(screen.getByRole('link', { name }).parentElement ?? document.body, 'position') ===
  'absolute';

beforeAll(() => sizedBy(() => ({ width: WIDE, height: 400 })));

beforeEach(() => {
  windowWidth(PHONE);
});

describe('a section of the home', () => {
  it('is its heading over a plain row where its layout has no shape', () => {
    draw('rail');

    expect(screen.getByText('Tonight: Picked')).toBeTruthy();
    expect(screen.getByText('a plain row')).toBeTruthy();
  });

  it('is a plain row for text too large to stand on a picture', () => {
    vi.spyOn(Dimensions, 'get').mockReturnValue({ ...Dimensions.get('window'), fontScale: 2 });

    draw('mosaic');

    expect(screen.getByText('a plain row')).toBeTruthy();
  });

  it.each([PHONE, WIDE])('links every title of every shape at %i px', (width) => {
    windowWidth(width);

    for (const layout of SHAPED_LAYOUTS) {
      const { unmount } = draw(layout);
      expect(screen.queryByText('a plain row'), layout).toBeNull();
      expect(
        screen.getAllByRole('link').map((link) => link.getAttribute('href')),
        layout,
      ).toEqual(expect.arrayContaining(['/movie/itm_heat', '/movie/itm_ronin']));
      unmount();
    }
  });
});

it.each(SHAPED_LAYOUTS.map((layout) => [layout, layout === 'episodes' ? 'page' : 'bare']))(
  'lifts a held title of %s on what its picture needs: %s',
  (layout, ground) => {
    const lifts: TitleMenuProps['lift'][] = [];

    draw(layout, {}, recordingLifts(lifts));

    expect([...new Set(lifts)]).toEqual([ground]);
  },
);

const arrived = (day: number, over: Partial<RowEntry['arrival']> = {}): RowEntry => ({
  entry: andor,
  rank: 1,
  note: 'Season 2, 3 new episodes',
  arrival: {
    season: 2,
    episode: 4,
    count: 3,
    at: new Date(2026, 11, day).toISOString(),
    ...over,
  },
});

describe('new episodes', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 28, 20), toFake: ['Date'] }));

  it('say in words which one came, and when', () => {
    draw('episodes', { entries: [arrived(27, { count: 1 })] });

    expect(screen.getByText('Season 2, episode 4')).toBeTruthy();
    expect(screen.getByText('New yesterday')).toBeTruthy();
    expect(names()).toEqual(['Andor, Season 2, episode 4, New yesterday']);
  });

  it('say how many came at once', () => {
    draw('episodes', { entries: [arrived(28)] });

    expect(names()).toEqual(['Andor, Season 2, 3 new episodes, New today']);
  });

  it('are the shows alone where the server left out what came', () => {
    draw('episodes', { entries: rowsOf(andor) });

    expect(names()).toEqual(['Andor']);
  });
});

describe('films that end tonight', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 28, 20), toFake: ['Date'] }));

  it('says when each would end, were it started now', () => {
    draw('ends', { entries: rowsOf(heat, ronin) });

    expect(names()).toEqual(['Heat, ends at 10:50 PM', 'Ronin, ends at 10:02 PM']);
    expect(screen.getByText('Ends at 10:50 PM')).toBeTruthy();
  });

  it('leaves out a title of no known length', () => {
    draw('ends', { entries: rowsOf(heat, andor, movieEntry('itm_3', 'Unprobed')) });

    expect(names()).toEqual(['Heat, ends at 10:50 PM']);
  });
});

describe('what a title leads to', () => {
  it('opens on that title, what resembles it beside it', () => {
    draw('because', { lead: { type: 'title', entry: ronin }, entries: rowsOf(heat) });

    expect(names()).toEqual(['You watched Ronin', 'Heat']);
    expect(headings()).toEqual(['So you may like']);
  });

  it('lays that title over a column as tall as the row beside it, for it asks for no height', () => {
    draw('because', { lead: { type: 'title', entry: ronin }, entries: rowsOf(heat) });

    expect(isLaidOver('You watched Ronin')).toBe(true);
    expect(isLaidOver('Heat')).toBe(false);
  });

  it('keeps the heading of its section where the server names no title', () => {
    draw('because', { entries: rowsOf(heat) });

    expect(names()).toEqual(['Heat']);
    expect(headings()).toEqual(['Tonight']);
  });
});

describe('somebody the viewer keeps coming back to', () => {
  const mann = {
    type: 'person',
    name: 'Michael Mann',
    photo: null,
    directs: true,
    held: 5,
    seen: 2,
  } as const;

  it('lines their titles up along the years, oldest first', () => {
    draw('person', { lead: mann, entries: rowsOf(ronin, andor, heat) });

    expect(headings()).toEqual(['Michael Mann']);
    expect(names()).toEqual(['Andor', 'Heat, 1995', 'Ronin, 1998']);
  });

  it('says what they do, beside their portrait on a wide page', () => {
    windowWidth(WIDE);

    draw('person', { lead: { ...mann, directs: false, photo: '/mann.jpg' } });

    expect(screen.getByText(/starring/i)).toBeTruthy();
    expect(document.querySelector('img[src*="mann.jpg"]')).toBeTruthy();
  });

  it('is a row along the years where the server names nobody', () => {
    draw('person');

    expect(screen.getByText('Tonight: Picked')).toBeTruthy();
    expect(names()).toEqual(['Heat, 1995', 'Ronin, 1998']);
  });
});

describe('titles that tell themselves', () => {
  it('writes the line of each over its picture, or its name where it has none', () => {
    draw('lines');

    expect(names().slice(0, 1)).toEqual(['Heat. A Los Angeles crime saga']);
    expect(screen.getByText('A Los Angeles crime saga')).toBeTruthy();
    expect(screen.getByText('7.9★ · 1995')).toBeTruthy();
    expect(screen.getAllByText('Ronin')).toHaveLength(2);
  });
});

describe('a genre as a wall of pictures', () => {
  it('says why a title is there under its name', () => {
    draw('mosaic', { entries: [{ entry: heat, rank: 1, note: 'New' }, ...rowsOf(ronin)] });

    expect(names()).toEqual(['Heat, New', 'Ronin']);
    expect(screen.getByText('New')).toBeTruthy();
  });
});

describe('a chapter of its own', () => {
  it('sets its name and its reason over the picture of its first title', () => {
    draw('collection');

    expect(headings()).toEqual(['Tonight']);
    expect(screen.getByText('Picked')).toBeTruthy();
    expect(names()).toEqual(['Heat', 'Ronin']);
  });

  it('draws with no title and no reason', () => {
    draw('collection', { reason: null, entries: [] });

    expect(headings()).toEqual(['Tonight']);
    expect(screen.queryByRole('link')).toBeNull();
  });
});
