import { metadata } from '@kromatv/client/test';
import { windowWidth } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SheetHandle } from '#mobile/components/ui';
import type { GenrePickerSheetProps } from './genre-picker-sheet.component';
import { filmCard } from '#mobile/lib/offline/catalogue.fixture';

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
const { openPage, resetPhone } = await import('#mobile/screens/title-screen.fixture');

const withGenres = <T extends object>(card: T, genres: string[]) => ({
  ...card,
  metadata: metadata({ genres }),
});

const FILMS = [
  withGenres(filmCard('m1', 'Dune'), ['Drama', 'Science Fiction']),
  withGenres(filmCard('m2', 'Heat'), ['Drama', 'Crime']),
];

function sheet(props: Partial<GenrePickerSheetProps> = {}) {
  const handle = createRef<SheetHandle>();
  const onPick = vi.fn();
  openPage(<GenrePickerSheet ref={handle} titles={FILMS} onPick={onPick} {...props} />);
  act(() => handle.current?.present());
  return onPick;
}

const tiles = () => screen.queryAllByRole('button').map((tile) => tile.textContent);

beforeEach(() => windowWidth(390));

afterEach(resetPhone);

describe('the genre picker', () => {
  it('counts each genre over the titles, in alphabetical order', () => {
    sheet();

    expect(tiles()).toEqual(['Crime1 title', 'Drama2 titles', 'Science Fiction1 title']);
  });

  it('hands back the genre pressed', () => {
    const onPick = sheet();

    fireEvent.click(screen.getByRole('button', { name: 'Science Fiction, 1 title' }));

    expect(onPick).toHaveBeenCalledExactlyOnceWith('science-fiction');
  });

  it('offers every title again where the pick narrows a page', () => {
    const onClear = vi.fn();
    const onPick = sheet({ genre: 'crime', onClear });

    fireEvent.click(screen.getByRole('button', { name: 'All, 2 titles' }));

    expect(tiles()[0]).toBe('All2 titles');
    expect(onClear).toHaveBeenCalledOnce();
    expect(onPick).not.toHaveBeenCalled();
  });

  it.each([
    ['the genre of the page', { genre: 'crime' }, ['Crime, 1 title']],
    [
      'all of them, on a page that is not narrowed',
      { onClear: () => undefined },
      ['All, 2 titles'],
    ],
    ['none, where no genre is open', {}, []],
  ])('lights %s', (_what, props, lit) => {
    sheet(props);

    const pressed = screen.queryAllByRole('button', { pressed: true });

    expect(pressed.map((tile) => tile.getAttribute('aria-label'))).toEqual(lit);
  });

  it('puts behind a genre the picture of one of its titles', () => {
    const pictured = Object.assign(withGenres(filmCard('m3', 'Up'), ['Family']), {
      metadata: metadata({ genres: ['Family'], backdropUrl: '/art/up.webp' }),
    });

    sheet({ titles: [...FILMS, pictured] });

    expect(document.body.innerHTML).toContain('/art/up.webp');
  });

  it('draws what it is given while the titles are on their way', () => {
    sheet({ titles: undefined, waiting: <p>one moment</p> });

    expect(screen.getByText('one moment')).toBeTruthy();
    expect(tiles()).toEqual([]);
  });
});
