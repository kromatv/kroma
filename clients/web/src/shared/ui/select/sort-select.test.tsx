// @vitest-environment jsdom

import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SortSelect } from './sort-select.component';

const { clearPressGuard, render } = createInputTestHost();

const MODES = ['added', 'title'] as const;
type Mode = (typeof MODES)[number];

afterEach(() => {
  cleanup();
  clearPressGuard();
  windowWidth(0);
});

function sorter(sort: Mode = 'added') {
  const onSort = vi.fn();
  render(
    <I18nProvider locale="en">
      <SortSelect
        modes={MODES}
        sort={sort}
        onSort={onSort}
        labels={{ added: 'browse.sort.added', title: 'browse.sort.title' }}
        icons={{ added: 'history', title: 'sort-ascending-letters' }}
      />
    </I18nProvider>,
  );
  return onSort;
}

describe('SortSelect', () => {
  it('sorts by the mode picked from its list', () => {
    const onSort = sorter();

    fireEvent.click(screen.getByRole('combobox'));
    clearPressGuard();
    fireEvent.click(screen.getByRole('option', { name: /Title/ }));

    expect(onSort).toHaveBeenCalledWith('title');
  });

  it('shows only its icon on a phone, and still names the sort', () => {
    sorter('title');

    const trigger = screen.getByRole('combobox');

    expect(trigger.textContent).toBe('');
    expect(trigger.getAttribute('aria-label')).toBe('Sort by: Title (A-Z)');
  });

  it('names the sort in words from a tablet up', () => {
    windowWidth(800);

    sorter('title');

    expect(screen.getByRole('combobox').textContent).toBe('Title (A-Z)');
  });
});
