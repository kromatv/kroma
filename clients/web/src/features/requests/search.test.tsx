import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchScope } from './discover-search';

let permissions: string[] = [];
let loading = false;
let discovering = false;
let failed = false;
const searched = vi.fn();

vi.mock('#web/shared/lib/providers/auth', () => ({ useAuth: () => ({ user: { permissions } }) }));
vi.mock('#web/features/requests/use-discover-search.hook', () => ({
  useDiscoverSearch: (query: string, type: string) => {
    searched(query, type);
    return { loading, discovering, failed, local: [], people: [], discover: [], canDiscover: true };
  },
  useTrending: () => ({ loading: false, error: null, entries: [] }),
}));
vi.mock('#web/features/requests/search-results.component', () => ({
  SearchResults: ({ scope }: { scope: SearchScope }) => <p>{`results in ${scope}`}</p>,
}));
vi.mock('#web/features/requests/trending.component', () => ({
  TrendingBrowse: () => <p>trending</p>,
}));

const { SearchPage } = await import('./search.component');
const { render } = createInputTestHost();

function open(query: string, scope: SearchScope = 'all') {
  const setQuery = vi.fn();
  const setType = vi.fn();
  render(
    <I18nProvider locale="en">
      <SearchPage
        query={query}
        type="all"
        scope={scope}
        setQuery={setQuery}
        setType={setType}
        setScope={vi.fn()}
      />
    </I18nProvider>,
  );
  return { setQuery, setType };
}

beforeEach(() => {
  permissions = ['requests.create'];
  loading = false;
  discovering = false;
  failed = false;
  searched.mockReset();
});

describe('the search page', () => {
  it('shows the results of a query in the part the viewer picked', () => {
    open('dune', 'discover');

    expect(screen.getByText('results in discover')).toBeTruthy();
    expect(searched).toHaveBeenCalledWith('dune', 'all');
  });

  it('browses what is trending before anything is typed', () => {
    open('  ');

    expect(screen.getByText('trending')).toBeTruthy();
  });

  it('empties the query from its clear button', () => {
    const { setQuery } = open('dune');

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));

    expect(setQuery).toHaveBeenCalledWith('');
  });

  it('hands back the kind of title the viewer picks', () => {
    const { setType } = open('dune');

    fireEvent.click(screen.getByRole('combobox', { name: /Kind of title/ }));
    fireEvent.click(screen.getByRole('option', { name: /Shows/ }));

    expect(setType).toHaveBeenCalledWith('tv');
  });

  it('counts each part of a query above its results', () => {
    open('dune');

    expect(screen.getByRole('group', { name: 'Where to look' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Everywhere' })).toBeTruthy();
    expect(screen.getAllByText('0')).toHaveLength(2);
  });

  it('counts nothing while it looks', () => {
    loading = true;

    open('dune');

    expect(screen.getByRole('group', { name: 'Where to look' })).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('counts nothing while the provider has yet to answer', () => {
    discovering = true;

    open('dune');

    expect(screen.queryByText('0')).toBeNull();
  });

  it('counts nothing when the search failed', () => {
    failed = true;

    open('dune');

    expect(screen.getByRole('group', { name: 'Where to look' })).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
  });

  it('offers no part to pick before anything is typed', () => {
    open('');

    expect(screen.queryByRole('group', { name: 'Where to look' })).toBeNull();
  });

  it('keeps a viewer who cannot request to the library, with nothing to browse', () => {
    permissions = [];

    open('');

    expect(screen.getByText('Start typing to search.')).toBeTruthy();
    expect(screen.queryByText('trending')).toBeNull();
    expect(screen.queryByRole('combobox', { name: /Kind of title/ })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Where to look' })).toBeNull();
  });
});
