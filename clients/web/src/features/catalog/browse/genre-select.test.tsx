// @vitest-environment jsdom

import { type GenreCount, genreSegment } from '@kromatv/core';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GenreSelect } from './genre-select.component';

const { clearPressGuard, render } = createInputTestHost();

const GENRES: GenreCount[] = [
  { slug: 'drama', name: 'Drama', count: 7 },
  { slug: 'comedy', name: 'Comedy', count: 3 },
];

afterEach(() => {
  cleanup();
  clearPressGuard();
});

function picker(genre?: string) {
  const onGenre = vi.fn();
  render(
    <I18nProvider locale="en">
      <GenreSelect genres={GENRES} genre={genre} onGenre={onGenre} />
    </I18nProvider>,
  );
  fireEvent.click(screen.getByRole('combobox'));
  clearPressGuard();
  return onGenre;
}

describe('GenreSelect', () => {
  it('picks a genre from the whole list', () => {
    const onGenre = picker();

    fireEvent.click(screen.getByRole('option', { name: /Comedy/ }));

    expect(onGenre).toHaveBeenCalledWith(genreSegment('comedy'));
  });

  it('clears the pick from All', () => {
    const onGenre = picker(genreSegment('drama'));

    fireEvent.click(screen.getByRole('option', { name: /All/ }));

    expect(onGenre).toHaveBeenCalledWith(undefined);
  });
});
