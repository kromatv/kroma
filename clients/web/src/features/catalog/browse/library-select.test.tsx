import { type Library, LibraryId } from '@kromatv/client/media';
import { shelvesOf } from '@kromatv/core';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LibrarySelect } from './library-select.component';

const { render } = createInputTestHost();

const FILMS = LibraryId.parse('films');
const KIDS = LibraryId.parse('kids');

const LIBRARIES: Pick<Library, 'id' | 'name'>[] = [
  { id: FILMS, name: 'Films in 4K' },
  { id: KIDS, name: 'Kids' },
];

const SHELVES = shelvesOf([{ library: FILMS }, { library: KIDS }, { library: KIDS }], LIBRARIES);

function select(shelves = SHELVES, value?: LibraryId) {
  const onValueChange = vi.fn();
  const view = render(
    <I18nProvider locale="en">
      <LibrarySelect shelves={shelves} value={value} onValueChange={onValueChange} />
    </I18nProvider>,
  );
  return { onValueChange, container: view.container };
}

function pick(option: RegExp) {
  fireEvent.click(screen.getByRole('combobox'));
  fireEvent.click(screen.getByRole('option', { name: option }));
}

describe('LibrarySelect', () => {
  it('draws nothing when there is no library to choose', () => {
    const { container } = select([]);

    expect(container.textContent).toBe('');
  });

  it('lists each library with how many titles it holds, and picks one', () => {
    const { onValueChange } = select();

    fireEvent.click(screen.getByRole('combobox', { name: 'Library' }));
    const listed = screen.getAllByRole('option').map((option) => option.textContent);
    fireEvent.click(screen.getByRole('option', { name: /Kids/ }));

    expect(listed).toEqual(['All libraries', 'Films in 4K1', 'Kids2']);
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(KIDS);
  });

  it('goes back to every library', () => {
    const { onValueChange } = select(SHELVES, KIDS);

    pick(/All libraries/);

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it('folds to its icon on a phone, still naming its pick', () => {
    windowWidth(390);

    select(SHELVES, KIDS);

    expect(screen.getByRole('combobox', { name: 'Library: Kids' }).textContent).toBe('');
  });
});
