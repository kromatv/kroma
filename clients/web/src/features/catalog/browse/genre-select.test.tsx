import { genreSegment } from '@kromatv/core';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { filmCard, metadataOf } from '#web/features/catalog/catalog-stage.fixture';
import { GenreSelect, type GenreSelectProps } from './genre-select.component';

const { render } = createInputTestHost();

const film = (title: string, genres: string[], backdrop?: string) => ({
  ...filmCard(title, { metadata: metadataOf({ genres, backdropUrl: backdrop }) }),
  backdrop,
});

const FILMS = [
  film('Heat', ['Drama', 'Crime'], '/api/images/heat.webp'),
  film('Amelie', ['Comedy']),
  film('Dune', ['Drama']),
];

function select(props: Partial<GenreSelectProps> = {}) {
  const heard = { onGenre: vi.fn(), onClear: vi.fn() };
  render(
    <I18nProvider locale="en">
      <GenreSelect titles={FILMS} {...heard} {...props} />
    </I18nProvider>,
  );
  return heard;
}

const button = (name: string) => screen.getByRole('button', { name });
const open = () => fireEvent.click(screen.getByRole('button', { name: /^Genres/ }));

beforeEach(() => windowWidth(1280));

describe('GenreSelect', () => {
  it('counts the genres over the titles, all of them first', () => {
    select();

    open();

    const [, ...tiles] = screen.getAllByRole('button').map((tile) => tile.textContent);
    expect(tiles.filter(Boolean)).toEqual([
      'All3 titles',
      'Comedy1 title',
      'Crime1 title',
      'Drama2 titles',
    ]);
  });

  it('picks a genre from the whole list', () => {
    const { onGenre } = select();
    open();

    fireEvent.click(button('Comedy, 1 title'));

    expect(onGenre).toHaveBeenCalledExactlyOnceWith(genreSegment('comedy'));
  });

  it('clears the pick from All', () => {
    const { onClear, onGenre } = select({ genre: genreSegment('drama') });
    open();

    fireEvent.click(button('All, 3 titles'));

    expect(onClear).toHaveBeenCalledOnce();
    expect(onGenre).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 'Genres'],
    [genreSegment('drama'), 'Genres: Drama'],
  ])('is named after the genre picked, %s', (genre, name) => {
    select({ genre });

    expect(button(name)).toBeTruthy();
  });

  it('keeps its name and offers no All where a genre is always open', () => {
    select({ genre: genreSegment('drama'), onClear: undefined });

    open();

    expect(button('Genres')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^All/ })).toBeNull();
    expect(button('Drama, 2 titles').getAttribute('aria-pressed')).toBe('true');
  });

  it('puts behind a genre the picture of one of its titles', () => {
    select();

    open();

    expect(document.body.innerHTML).toContain('/api/images/heat.webp');
  });
});
