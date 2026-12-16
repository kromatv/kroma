// @vitest-environment jsdom

import type { GenreCount } from '@kromatv/core';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost, rowHolding, windowWidth } from '@kromatv/ui/testing';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BrowseBar } from './browse-bar.component';
import { LanguageSelect } from './language-select.component';

const { clearPressGuard, render } = createInputTestHost();

const GENRES: GenreCount[] = [{ slug: 'drama', name: 'Drama', count: 7 }];

const scrolled = vi.fn();

beforeEach(() => {
  Element.prototype.scrollIntoView = scrolled;
});

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  cleanup();
  clearPressGuard();
  windowWidth(0);
});

function bar(genres: GenreCount[] = GENRES) {
  render(
    <I18nProvider locale="en">
      <BrowseBar
        sort="added"
        onSort={vi.fn()}
        genres={genres}
        onGenre={vi.fn()}
        filters={
          <LanguageSelect
            stream="audio"
            languages={[{ code: 'fr', count: 2 }]}
            onValueChange={vi.fn()}
          />
        }
      />
    </I18nProvider>,
  );
  return screen.getAllByRole('combobox').map((select) => select.getAttribute('aria-label'));
}

describe('BrowseBar', () => {
  it('sets the sort beside the genre chips on a phone, the other selects on the line below', () => {
    const order = bar();
    const sort = screen.getByRole('combobox', { name: /Sort by/ });
    const genres = screen.getByRole('combobox', { name: 'Genres' });

    expect(order).toEqual(['Sort by: Recently added', 'Genres', 'Audio language']);
    expect(rowHolding(sort, 'Drama')).not.toBeNull();
    expect(rowHolding(genres, 'Drama')).toBeNull();
  });

  it('lines every select up after the chips from a tablet up', () => {
    windowWidth(800);

    expect(bar()).toEqual(['Genres', 'Audio language', 'Sort by: Recently added']);
  });

  it('keeps the selects on one line of their own, so they move under the chips together', () => {
    windowWidth(1440);
    bar();
    const sort = screen.getByRole('combobox', { name: /Sort by/ });

    expect(rowHolding(sort, 'Genres')?.textContent).not.toContain('Drama');
  });

  it('keeps the sort and the filters when the catalogue has no genre', () => {
    expect(bar([])).toEqual(['Sort by: Recently added', 'Audio language']);
    expect(screen.queryByRole('button', { name: 'All' })).toBeNull();
  });
});
