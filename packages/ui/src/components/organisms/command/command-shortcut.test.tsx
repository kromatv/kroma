// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onScreen } from '#ui/testing';
import { Command } from './command.component';
import type { CommandItem } from './command-list';

const ITEMS: CommandItem[] = [
  { id: 'profile', label: 'Profile', group: 'Settings', icon: 'user', shortcut: '⌘P' },
  { id: 'folder', label: 'New Folder', group: 'Actions', shortcut: '⇧⌘N' },
  { id: 'delete', label: 'Delete', group: 'Actions', shortcut: '⌫' },
];

afterEach(cleanup);

function show() {
  render(
    onScreen(
      <Command.Root items={ITEMS} onSelect={vi.fn()} onClose={vi.fn()}>
        <Command.Input label="Search" />
        <Command.List />
        <Command.Empty>No results found.</Command.Empty>
      </Command.Root>,
    ),
  );
}

const row = (name: string) => screen.getByRole('button', { name });

const glyphs = (name: string) => row(name).querySelectorAll('svg').length;

describe('a row with a shortcut', () => {
  it('draws a letter of it as a spelled cap', () => {
    show();

    expect(within(row('Profile')).getByText('P')).toBeTruthy();
  });

  it('draws each modifier as the glyph on its key rather than as a character', () => {
    show();

    expect(within(row('New Folder')).getByText('N')).toBeTruthy();
    expect(within(row('New Folder')).queryByText(/[⇧⌘]/u)).toBeNull();
    expect(glyphs('New Folder')).toBe(2);
    expect(glyphs('Delete')).toBe(1);
  });

  it('keeps the row named by its label alone', () => {
    show();

    expect(row('Profile')).toBeTruthy();
  });

  it('is not searched, since a reader types what a row says rather than its keys', () => {
    show();

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: '⌫' } });

    expect(screen.getByText('No results found.')).toBeTruthy();
  });
});
