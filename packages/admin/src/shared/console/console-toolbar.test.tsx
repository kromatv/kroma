// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { windowWidth } from '@kromatv/ui/testing';
import { cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleStage } from '#admin/shared/platform/console.fixture';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { ConsoleToolbar } from '#admin/shared/console/console-toolbar.component';
import { PageActions } from '#admin/shared/console/page-actions.component';
import { ConsoleSearch } from '#admin/shared/console/table-console';

const KEYBOARD = { entry: { physicalKeyboard: true } };

afterEach(() => {
  cleanup();
  windowWidth(0);
});

function toolbar(actions: ReactNode) {
  render(
    <ConsoleStage>
      <KitProvider config={KEYBOARD}>
        <ConsoleToolbar
          search={<ConsoleSearch value="" onChange={vi.fn()} placeholder="Search a title" />}
          filters={
            <ConsoleFilters.Root active={0} onReset={vi.fn()}>
              <ConsoleFilters.Item label="Kind">{null}</ConsoleFilters.Item>
            </ConsoleFilters.Root>
          }
          actions={actions}
        />
      </KitProvider>
    </ConsoleStage>,
  );
}

function lineOf(one: HTMLElement, other: HTMLElement): HTMLElement {
  let line = one.parentElement;
  while (line && !line.contains(other)) {
    line = line.parentElement;
  }
  return line ?? document.body;
}

describe('a console toolbar on a phone', () => {
  it('keeps the search, the filters and the actions on one line, the buttons as glyphs', () => {
    windowWidth(390);

    toolbar(<PageActions primary={{ label: 'Add', icon: 'plus', onPress: vi.fn() }} />);

    const line = lineOf(screen.getByLabelText('Search a title'), screen.getByLabelText('Add'));
    expect(line.contains(screen.getByRole('button', { name: 'Filters' }))).toBe(true);
    expect(getComputedStyle(line).flexDirection).toBe('row');
    expect(screen.getByRole('button', { name: 'Filters' }).textContent).toBe('');
    expect(screen.getByRole('button', { name: 'Add' }).textContent).toBe('');
  });

  it('keeps the search and the filter button on one line when nothing else is there', () => {
    windowWidth(390);

    toolbar(null);

    const search = screen.getByLabelText('Search a title');
    const filters = screen.getByRole('button', { name: 'Filters' });
    expect(getComputedStyle(lineOf(search, filters)).flexDirection).toBe('row');
    expect(filters.textContent).toBe('');
  });
});
