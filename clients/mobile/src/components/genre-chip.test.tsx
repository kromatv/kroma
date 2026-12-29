import { metadata } from '@kromatv/client/test';
import { windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { filmCard, seriesCard } from '#mobile/lib/offline/catalogue.fixture';

vi.mock(
  'expo-router',
  async () => (await import('#mobile/screens/title-screen.fixture')).routerStub,
);
vi.mock(
  '#mobile/lib/i18n',
  async () => (await import('#mobile/screens/title-screen.fixture')).i18nStub,
);
vi.mock(
  '#mobile/lib/session',
  async () => (await import('#mobile/screens/title-screen.fixture')).sessionStub,
);

const { GenreDoorChip, GenreFilterChip } = await import('./genre-chip.component');
const { openPage, phone, resetPhone } = await import('#mobile/screens/title-screen.fixture');

const withGenre = <T extends object>(card: T, genre: string) => ({
  ...card,
  metadata: metadata({ genres: [genre] }),
});

const FILM = withGenre(filmCard('m1', 'Heat'), 'Crime');
const SHOW = withGenre(seriesCard('s1', 'Dark'), 'Drama');

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const tiles = () => screen.getAllByRole('button').map((tile) => tile.textContent);

beforeEach(() => windowWidth(390));

afterEach(resetPhone);

function door(kind: 'movie' | 'show' | null) {
  phone.answers['/movies?view=card'] = [FILM];
  phone.answers['/shows?view=card'] = [SHOW];
  const onPick = vi.fn();
  openPage(<GenreDoorChip kind={kind} onPick={onPick} />);
  return onPick;
}

describe('the chip that leads to a genre', () => {
  it('asks for the library once it opens', async () => {
    door(null);
    const before = [...phone.asked];

    press('nav.genres');
    const waiting = screen.queryByText('common.loading');

    expect(before).toEqual([]);
    expect(waiting).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Crime, 1 title' })).toBeTruthy();
  });

  it.each([
    ['movie', 'Crime1 title', 'Drama1 title'],
    ['show', 'Drama1 title', 'Crime1 title'],
  ] as const)('offers the genres of a %s alone', async (kind, offered, left) => {
    door(kind);

    press('nav.genres');
    await screen.findByText(offered.replace('1 title', ''));

    expect(tiles()).toContain(offered);
    expect(tiles()).not.toContain(left);
  });

  it('hands over the genre picked and closes', async () => {
    const onPick = door(null);
    press('nav.genres');

    fireEvent.click(await screen.findByRole('button', { name: 'Crime, 1 title' }));

    expect(onPick).toHaveBeenCalledExactlyOnceWith('crime');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says that the server failed', async () => {
    openPage(<GenreDoorChip kind={null} onPick={vi.fn()} />);

    press('nav.genres');

    expect(await screen.findByText('error.serverBody')).toBeTruthy();
  });
});

describe('the chip that narrows a page to a genre', () => {
  const CRIME = { slug: 'crime', name: 'Crime', count: 1 };

  function filter(genre: typeof CRIME | null) {
    const onGenre = vi.fn();
    openPage(<GenreFilterChip titles={[FILM, SHOW]} genre={genre} onGenre={onGenre} />);
    return onGenre;
  }

  it.each([
    [null, 'nav.genres', 'false'],
    [CRIME, 'genre.crime', 'true'],
  ])('is named after the genre in force, and lit while there is one', (genre, name, lit) => {
    filter(genre);

    expect(screen.getByRole('button', { name }).getAttribute('aria-pressed')).toBe(lit);
  });

  it.each([
    ['Drama, 1 title', 'drama'],
    ['All, 2 titles', null],
  ])('hands over %s and closes', (tile, picked) => {
    const onGenre = filter(CRIME);
    press('genre.crime');

    press(tile);

    expect(onGenre).toHaveBeenCalledExactlyOnceWith(picked);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
