import { metadata } from '@kromatv/client/test';
import { windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { filmCard, seriesCard } from '#mobile/lib/offline/catalogue.fixture';

const setParams = vi.hoisted(() => vi.fn());

vi.mock(
  '@shopify/flash-list',
  async () => (await import('#mobile/components/flash-list.fixture')).flashListStub,
);
vi.mock('@kromatv/app', () => ({ posterWidth: () => 120 }));
vi.mock('#mobile/components/title-menu/title-menu.component', () => ({
  TitleMenu: ({ children }: Readonly<{ children: (open?: () => void) => ReactNode }>) =>
    children(undefined),
}));
vi.mock('expo-router', async () => {
  const { routerStub } = await import('#mobile/screens/title-screen.fixture');
  return { ...routerStub, useRouter: () => ({ ...routerStub.useRouter(), setParams }) };
});
vi.mock(
  '#mobile/lib/i18n',
  async () => (await import('#mobile/screens/title-screen.fixture')).i18nStub,
);
vi.mock(
  '#mobile/lib/session',
  async () => (await import('#mobile/screens/title-screen.fixture')).sessionStub,
);

const { default: GenreRoute } = await import('#mobile/app/(app)/genre/[name]');
const { sizeList } = await import('#mobile/components/flash-list.fixture');
const { openPage, phone, resetPhone } = await import('#mobile/screens/title-screen.fixture');

const about = <T extends object>(card: T, over: object) => ({
  ...card,
  metadata: metadata({ genres: ['Drama'], ...over }),
});

const FILMS = [
  about(filmCard('m1', 'Heat film'), { rating: 7 }),
  about(filmCard('m2', 'Amour film'), { rating: 8, genres: ['Drama', 'Romance'] }),
];
const SHOWS = [about(seriesCard('s1', 'Dark series'), { rating: 9 })];

async function genre(params: object, films: object[] = FILMS, shows: object[] = SHOWS) {
  Object.assign(phone, { params });
  phone.answers['/movies?view=card'] = films;
  phone.answers['/shows?view=card'] = shows;
  openPage(<GenreRoute />);
  await screen.findByText('nav.genres');
  sizeList({ width: 390, height: 800 });
}

const posters = () => screen.getAllByText(/ (film|series)$/).map((poster) => poster.textContent);
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => windowWidth(390));

afterEach(() => {
  resetPhone();
  setParams.mockReset();
});

describe('the page of a genre', () => {
  it('shows its films and its series, best rated first', async () => {
    await genre({ name: '18' });

    expect(posters()).toEqual(['Dark series', 'Amour film', 'Heat film']);
  });

  it('puts them in the order picked', async () => {
    await genre({ name: '18' });

    press('browse.sort.rating');
    fireEvent.click(await screen.findByText('browse.sort.title'));

    expect(posters()).toEqual(['Amour film', 'Dark series', 'Heat film']);
  });

  it('keeps the films or the series alone, and both again', async () => {
    await genre({ name: '18' });

    press('nav.films');
    const films = posters();
    press('nav.films');

    expect(films).toEqual(['Amour film', 'Heat film']);
    expect(posters()).toHaveLength(3);
  });

  it('opens on the kind it was reached from', async () => {
    await genre({ name: '18', kind: 'show' });

    expect(posters()).toEqual(['Dark series']);
  });

  it('offers no kind to a genre that has only one', async () => {
    await genre({ name: '10749' });

    expect(posters()).toEqual(['Amour film']);
    expect(screen.queryByRole('button', { name: 'nav.films' })).toBeNull();
  });

  it('goes to another genre in place', async () => {
    await genre({ name: '18' });
    press('nav.genres');

    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Romance, 1 title' }),
    );

    expect(setParams).toHaveBeenCalledExactlyOnceWith({ name: '10749' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says so when it holds nothing', async () => {
    await genre({ name: '37' });

    expect(screen.getByText('search.noResults')).toBeTruthy();
  });

  it('goes home from a link that names no genre', () => {
    openPage(<GenreRoute />);

    expect(screen.getByText('sent to /')).toBeTruthy();
  });
});
