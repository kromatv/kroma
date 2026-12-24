// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SheetHandle } from '#mobile/components/ui';
import { filmCard, seriesCard } from '#mobile/lib/offline/catalogue.fixture';

vi.mock(
  '@gorhom/bottom-sheet',
  async () => (await import('#mobile/components/ui/drawer.fixture')).drawerStub,
);
vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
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

const { GenrePickerSheet } = await import('./genre-picker-sheet.component');
const { openPage, phone, resetPhone } = await import('#mobile/screens/title-screen.fixture');

const withGenres = <T extends object>(card: T, genres: string[]) => ({
  ...card,
  metadata: {
    provider: 'tmdb',
    tmdbId: 1,
    title: null,
    overview: null,
    genres,
    tmdbUrl: 'https://www.themoviedb.org/movie/1',
  },
});

function sheet() {
  const handle = createRef<SheetHandle>();
  const onPick = vi.fn();
  openPage(<GenrePickerSheet ref={handle} onPick={onPick} />);
  return { onPick, present: () => act(() => handle.current?.present()) };
}

afterEach(() => {
  cleanup();
  resetPhone();
});

describe('the genre picker', () => {
  it('asks for nothing until it opens', () => {
    sheet();

    expect(phone.asked).toEqual([]);
  });

  it('counts each genre over the films and the series', async () => {
    phone.answers['/movies?view=card'] = [
      withGenres(filmCard('m1', 'Dune'), ['Drama']),
      withGenres(filmCard('m2', 'Heat'), ['Drama', 'Crime']),
    ];
    phone.answers['/shows?view=card'] = [withGenres(seriesCard('s1', 'Dark'), ['Drama'])];
    const { present } = sheet();

    present();

    const list = within(await screen.findByRole('list'));
    expect(list.getAllByRole('button').map((tile) => tile.textContent)).toEqual([
      'genre.drama3',
      'genre.crime1',
    ]);
  });

  it('hands back the genre pressed', async () => {
    phone.answers['/movies?view=card'] = [withGenres(filmCard('m1', 'Dune'), ['Science Fiction'])];
    phone.answers['/shows?view=card'] = [];
    const { onPick, present } = sheet();
    present();

    fireEvent.click(await screen.findByRole('button'));

    expect(onPick).toHaveBeenCalledExactlyOnceWith('science-fiction');
  });

  it('says it is waiting, then that the server failed', async () => {
    const { present } = sheet();

    present();
    const waiting = screen.queryByText('common.loading');

    expect(waiting).toBeTruthy();
    expect(await screen.findByText('error.serverBody')).toBeTruthy();
  });
});
