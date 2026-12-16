// @vitest-environment jsdom

import { KitProvider } from '@kromatv/ui/kit';
import { rowHolding, windowWidth } from '@kromatv/ui/testing';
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

describe('a console toolbar on a phone', () => {
  it('gives the search a line of its own when the filters and the actions share the toolbar', () => {
    windowWidth(390);

    toolbar(<PageActions primary={{ label: 'Add', icon: 'plus', onPress: vi.fn() }} />);

    const search = screen.getByPlaceholderText('Search a title');
    expect(rowHolding(search, 'Filters')).toBeNull();
    expect(screen.getByRole('button', { name: 'Filters' }).textContent).toContain('Filters');
    expect(screen.getByRole('button', { name: 'Add' }).textContent).toContain('Add');
  });

  it('keeps the search and the filter button on one line when nothing else is there', () => {
    windowWidth(390);

    toolbar(null);

    const search = screen.getByPlaceholderText('Search a title');
    const filters = screen.getByRole('button', { name: 'Filters' });
    let line = search.parentElement;
    while (line && !line.contains(filters)) {
      line = line.parentElement;
    }
    expect(line ? getComputedStyle(line).flexDirection : '').toBe('row');
    expect(filters.textContent).toBe('');
  });
});
