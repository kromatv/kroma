import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost, rowHolding, windowWidth } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BrowseBar } from './browse-bar.component';
import { LanguageSelect } from './language-select.component';

const { render } = createInputTestHost();

function bar(chips = <button type="button">Drama</button>) {
  render(
    <I18nProvider locale="en">
      <BrowseBar
        sort="added"
        onSort={vi.fn()}
        chips={chips}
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

const SELECTS = ['Audio language', 'Sort by: Recently added'];

describe('BrowseBar', () => {
  it('holds one line on a phone: the filters, then the sort, with no chips', () => {
    windowWidth(390);

    const order = bar();
    const sort = screen.getByRole('combobox', { name: /Sort by/ });

    expect(order).toEqual(SELECTS);
    expect(
      rowHolding(sort, '')?.contains(screen.getByRole('combobox', { name: 'Audio language' })),
    ).toBe(true);
    expect(screen.queryByText('Drama')).toBeNull();
  });

  it('lines every select up after the chips from a tablet up', () => {
    windowWidth(800);

    const order = bar();

    expect(order).toEqual(SELECTS);
    expect(screen.getByText('Drama')).toBeTruthy();
  });

  it('keeps the selects on one line of their own, so they move under the chips together', () => {
    windowWidth(1440);
    bar();
    const audio = screen.getByRole('combobox', { name: 'Audio language' });

    expect(rowHolding(audio, 'Recently added')?.textContent).not.toContain('Drama');
  });
});
