import { LibraryId } from '@kromatv/client/media';
import { shelvesOf } from '@kromatv/core';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LibraryChip } from '#tv/features/catalog/browse/library-chip.component';

const { render } = createInputTestHost();

const FILMS = LibraryId.parse('films');
const KIDS = LibraryId.parse('kids');

const SHELVES = shelvesOf(
  [{ library: FILMS }, { library: KIDS }, { library: KIDS }],
  [
    { id: FILMS, name: 'Films' },
    { id: KIDS, name: 'Kids' },
  ],
);

function chip(value?: LibraryId) {
  const onValueChange = vi.fn();
  render(
    <I18nProvider locale="en">
      <LibraryChip shelves={SHELVES} value={value} onValueChange={onValueChange} />
    </I18nProvider>,
  );
  return onValueChange;
}

describe('the library chip', () => {
  it('opens the libraries of the section, each with how many titles it holds', () => {
    const onValueChange = chip();

    fireEvent.click(screen.getByText('Library'));
    const listed = screen.getAllByRole('option').map((option) => option.textContent);
    fireEvent.click(screen.getByRole('option', { name: /Kids/ }));

    expect(listed).toEqual(['All libraries', 'Films1', 'Kids2']);
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(KIDS);
  });

  it('names its pick, and goes back to every library', () => {
    const onValueChange = chip(KIDS);

    fireEvent.click(screen.getByText('Kids'));
    fireEvent.click(screen.getByRole('option', { name: /All libraries/ }));

    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});
