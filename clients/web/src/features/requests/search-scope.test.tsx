// @vitest-environment jsdom
import { I18nProvider } from '@kromatv/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SearchScope } from './discover-search';
import { type ScopeCounts, SearchScopeSwitch } from './search-scope.component';

function show(counts: ScopeCounts | null, scope: SearchScope = 'all') {
  const onScopeChange = vi.fn();
  render(
    <I18nProvider locale="en">
      <SearchScopeSwitch scope={scope} counts={counts} onScopeChange={onScopeChange} />
    </I18nProvider>,
  );
  return onScopeChange;
}

afterEach(cleanup);

describe('the search scope switch', () => {
  it('counts the titles each part would show, everywhere being both', () => {
    show({ library: 3, discover: 1 });

    expect(screen.getByRole('radio', { name: 'Everywhere, 4 titles' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Library, 3 titles' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Discover, 1 title' })).toBeTruthy();
  });

  it('names the parts alone until the counts are known', () => {
    show(null);

    expect(screen.getByRole('radio', { name: 'Library' })).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('marks the part shown and hands back the one picked', () => {
    const onScopeChange = show({ library: 3, discover: 1 }, 'library');

    fireEvent.click(screen.getByRole('radio', { name: 'Discover, 1 title' }));

    expect(
      screen.getByRole('radio', { name: 'Library, 3 titles' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(onScopeChange).toHaveBeenCalledWith('discover');
  });
});
