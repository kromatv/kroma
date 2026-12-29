import { LibraryId } from '@kromatv/client/media';
import { shelvesOf } from '@kromatv/core';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string) => key,
}));

const { LibraryChip } = await import('./library-chip.component');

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
  render(<LibraryChip shelves={SHELVES} value={value} onValueChange={onValueChange} />);
  return onValueChange;
}

describe('a catalogue library filter', () => {
  it('opens every library with how many titles it holds, and hands back the one tapped', async () => {
    const onValueChange = chip();

    fireEvent.click(screen.getByText('browse.library'));
    const kids = await screen.findByText('Kids');
    const counts = ['1', '2'].map((count) => screen.queryByText(count) !== null);
    fireEvent.click(kids);

    expect(counts).toEqual([true, true]);
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(KIDS);
  });

  it('names its pick, and goes back to every library', async () => {
    const onValueChange = chip(KIDS);

    fireEvent.click(screen.getByText('Kids'));
    fireEvent.click(await screen.findByText('browse.allLibraries'));

    expect(screen.queryByText('browse.library')).toBeNull();
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});
