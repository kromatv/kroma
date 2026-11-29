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
  it('counts the titles each part would show', () => {
    show({ library: 3, discover: 12 });

    expect(screen.getByRole('group', { name: 'Where to look' })).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('12')).toBeTruthy();
  });

  it('names the parts alone until the counts are known', () => {
    show(null);

    expect(screen.getByRole('button', { name: 'Library' })).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('marks the part shown and hands back the one picked', () => {
    const onScopeChange = show({ library: 3, discover: 1 }, 'library');

    fireEvent.click(screen.getByRole('button', { name: 'Discover' }));

    expect(screen.getByRole('button', { name: 'Library' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(onScopeChange).toHaveBeenCalledWith('discover');
  });
});
