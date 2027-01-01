import type { CardSection, SectionLead } from '@kromatv/client/media';
import { SHAPED_LAYOUTS } from '@kromatv/core';
import { createInputTestHost, declared } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { homeOnScreen, homeSection } from '#tv/features/catalog/home/home.fixtures';
import { HomeSection } from '#tv/features/catalog/home/home-section.component';
import { mediaCard, metadata, show } from '#tv/shared/media.fixtures';

const host = createInputTestHost();

vi.mock('#tv/shared/providers/watched.component', () => ({
  useWatched: () => ({ has: (id: string) => id === 'm2' }),
}));

const HOUR = 3_600_000;

type Entry = CardSection['items'][number];

const film = (id: string, title: string, over: Parameters<typeof mediaCard>[0] = {}): Entry => ({
  type: 'movie',
  item: mediaCard({ id, title, durationMs: 2 * HOUR, ...over }),
});

const HEAT = film('m1', 'Heat', {
  year: 1995,
  metadata: metadata({ tagline: 'A Los Angeles crime saga', rating: 7.9 }),
});
const RONIN = film('m2', 'Ronin', { year: 1998 });
const SILO: Entry = { type: 'show', show: show({ id: 's1', title: 'Silo' }) };

const DE_NIRO: SectionLead = {
  type: 'person',
  name: 'Robert De Niro',
  directs: false,
  held: 9,
  seen: 4,
};

function draw(over: Partial<CardSection>) {
  const onHold = vi.fn();
  const section = homeSection({ items: [HEAT, RONIN], ...over });
  const { drawn, route } = homeOnScreen(<HomeSection section={section} onHold={onHold} />, {
    newLayouts: true,
  });
  host.render(drawn);
  return { route, onHold };
}

const press = (key: string) =>
  act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });

const tiles = () =>
  screen
    .getAllByRole('button')
    .map((tile) => tile.getAttribute('aria-label'))
    .filter((name) => !name?.startsWith('Show '));

beforeEach(() => {
  vi.setSystemTime(new Date(2026, 11, 28, 20));
});

describe('a section of the home on a television', () => {
  it.each(SHAPED_LAYOUTS)('opens a title of a section laid as %s', (layout) => {
    const { route } = draw({ layout });

    fireEvent.click(screen.getByRole('button', { name: /^Heat/ }));

    expect(route()).toMatchObject({ name: 'movie', params: { item: { id: 'm1' } } });
  });

  it('keeps the top ten as it is', () => {
    draw({ layout: 'ranked' });

    expect(screen.getByLabelText('Number 1')).toBeTruthy();
    expect(tiles()).toEqual(['Heat', 'Ronin, Watched']);
  });

  it('says in words which episode came and when', () => {
    const at = new Date(2026, 11, 28, 9).toISOString();
    draw({
      layout: 'episodes',
      items: [SILO, { type: 'show', show: show({ id: 's2', title: 'Andor' }) }],
      notes: { s1: 'S2 E5', s2: '3 new episodes' },
      arrivals: {
        s1: { season: 2, episode: 5, count: 1, at },
        s2: { season: 1, episode: 120, count: 3, at },
      },
    });

    expect(screen.getByText('Season 2, episode 5')).toBeTruthy();
    expect(tiles()).toEqual([
      'Silo, Season 2, episode 5, New today',
      'Andor, 3 new episodes, New today',
    ]);
  });

  it('says when a film started now would end, and leaves out what has no length', () => {
    draw({ layout: 'ends', items: [HEAT, SILO] });

    expect(screen.getByText('Ends at 10:00 PM')).toBeTruthy();
    expect(tiles()).toEqual(['Heat, ends at 10:00 PM']);
  });

  it('lets a title tell its own line', () => {
    draw({ layout: 'lines', items: [HEAT] });

    expect(screen.getByText('A Los Angeles crime saga')).toBeTruthy();
    expect(screen.getByText('7.9★ · 1995')).toBeTruthy();
  });

  it('puts the title it starts from first, with what resembles it beside it', async () => {
    const { route } = draw({
      layout: 'because',
      items: [RONIN],
      lead: { type: 'title', entry: HEAT },
    });
    const drawn = tiles();

    fireEvent.click(screen.getByRole('button', { name: 'You watched Heat' }));

    expect(drawn).toEqual(['You watched Heat', 'Ronin, Watched']);
    expect(screen.getByText('So you may like')).toBeTruthy();
    expect(route()).toMatchObject({ params: { item: { id: 'm1' } } });
  });

  it('names somebody beside their titles, the oldest first', () => {
    draw({ layout: 'person', items: [RONIN, HEAT], lead: DE_NIRO });

    expect(screen.getByText('Robert De Niro')).toBeTruthy();
    expect(screen.getByText("You've seen 4 of the 9 titles here")).toBeTruthy();
    expect(tiles()).toEqual(['Heat', 'Ronin, Watched']);
  });

  it('gives the page to the title under the focus once the focus rests on it', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    draw({ layout: 'stage', notes: { m1: 'Because you like heists', m2: 'Ninety car chases' } });
    const first = screen.queryByText('Because you like heists');

    await press('ArrowDown');
    await press('ArrowRight');
    act(() => void vi.advanceTimersByTime(1000));

    expect(first).toBeTruthy();
    expect(screen.getByText('Ninety car chases')).toBeTruthy();
  });

  it('opens the title of the list the focus moves to', async () => {
    draw({ layout: 'shelf', items: [HEAT, RONIN, SILO, film('m3', 'Thief')] });
    const before = screen.queryAllByText('Thief');

    for (const key of ['ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowRight']) {
      // oxlint-disable-next-line no-await-in-loop -- one press after the other.
      await press(key);
    }

    expect(before).toHaveLength(0);
    expect(screen.getAllByText('Thief')).toHaveLength(1);
  });

  it('says why the open title of a folded row is there', () => {
    draw({ layout: 'shelf', notes: { m1: 'Because you like heists', m2: 'Ninety car chases' } });

    expect(screen.getByText('Because you like heists')).toBeTruthy();
    expect(screen.getByLabelText(/Because you like heists$/)).toBeTruthy();
  });

  it('has the titles beside the open one ready, and no other', () => {
    draw({ layout: 'shelf', items: [HEAT, RONIN, SILO, film('m3', 'Thief')] });

    expect(screen.getAllByText('Ronin')).toHaveLength(1);
    expect(screen.queryAllByText('Silo')).toHaveLength(0);
  });

  it('leaves the title under the focus at its size in the list', async () => {
    draw({ layout: 'shelf' });

    await press('ArrowDown');

    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Heat/);
    expect(declared(screen.getByRole('button', { name: /^Heat/ }), 'transform') ?? '').toBe('');
  });

  it('keeps two rows of posters full', () => {
    const items = Array.from({ length: 23 }, (_, at) => film(`f${at}`, `Film ${at}`));
    draw({ layout: 'dense', items });

    expect(tiles()).toHaveLength(20);
  });
});
