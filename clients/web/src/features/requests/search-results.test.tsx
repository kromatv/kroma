// @vitest-environment jsdom
import type { DiscoverEntry } from '@kromatv/client/discovery';
import type { PersonHit, SearchHit } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast.fixture';
import type { SearchScope } from './discover-search';
import type { DiscoverSearchState } from './use-discover-search.hook';

const artwork = { posterFor: () => null, showPosterFor: () => null };

vi.mock('#web/shared/lib/auth', () => ({ useAuth: () => ({ client: { media: { artwork } } }) }));
vi.mock('#web/features/requests/discover-card.component', () => ({
  DiscoverCard: ({ entry }: { entry: DiscoverEntry }) => <p>{entry.title}</p>,
}));
vi.mock('#web/shared/ui/poster.component', () => ({
  Poster: ({ title }: { title: string }) => <p>{title}</p>,
}));
vi.mock('#web/shared/ui/route-link.component', () => ({
  RouteLink: ({ children }: { children?: ReactNode }) => <a href="/people">{children}</a>,
}));
vi.mock('#web/shared/ui/tile-grid.component', () => ({
  TileGrid: ({ children }: { children: (width: number) => ReactNode }) => (
    <div>{children(160)}</div>
  ),
}));

const { SearchResults } = await import('./search-results.component');

const OWNED: SearchHit = { type: 'movie', item: mediaItem({ id: 'm1', title: 'Dune' }) };
const PERSON: PersonHit = { name: 'Denis Villeneuve', titles: 1 };
const MISSING: DiscoverEntry = {
  kind: 'movie',
  tmdbId: 841,
  title: 'Dune (1984)',
  year: 1984,
  posterUrl: null,
  backdropUrl: null,
  overview: null,
  rating: null,
  inLibrary: false,
  localId: null,
  requestId: null,
  requestStatus: null,
  requestProgress: null,
};

function found(over: Partial<DiscoverSearchState> = {}): DiscoverSearchState {
  return {
    loading: false,
    local: [OWNED],
    people: [PERSON],
    discover: [MISSING],
    canDiscover: true,
    ...over,
  };
}

function show(state: DiscoverSearchState, scope: SearchScope = 'all') {
  const onScopeChange = vi.fn();
  render(
    <I18nProvider locale="en">
      <SearchResults state={state} scope={scope} onScopeChange={onScopeChange} />
    </I18nProvider>,
  );
  return onScopeChange;
}

afterEach(cleanup);

describe('the search results', () => {
  it('shows the library and what it could request, each part counted', () => {
    show(found());

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('Dune (1984)')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Everywhere, 2 titles' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'In your library, 1 title' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Discover, 1 title' })).toBeTruthy();
  });

  it('keeps to the library, its people included, when narrowed to it', () => {
    show(found(), 'library');

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('Denis Villeneuve')).toBeTruthy();
    expect(screen.queryByText('Dune (1984)')).toBeNull();
  });

  it('keeps to what the library could request when narrowed to it', () => {
    show(found(), 'discover');

    expect(screen.getByText('Dune (1984)')).toBeTruthy();
    expect(screen.queryByText('Dune')).toBeNull();
    expect(screen.queryByText('Denis Villeneuve')).toBeNull();
  });

  it('hands back the part the viewer picks', () => {
    const onScopeChange = show(found());

    fireEvent.click(screen.getByRole('radio', { name: 'Discover, 1 title' }));

    expect(onScopeChange).toHaveBeenCalledWith('discover');
  });

  it('says nothing was found in the part shown while the other part has titles', () => {
    show(found({ local: [], people: [] }), 'library');

    expect(screen.getByText('No results.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Discover, 1 title' })).toBeTruthy();
  });

  it('offers no choice to a viewer who cannot request, and shows them the library', () => {
    show(found({ discover: [], canDiscover: false }), 'discover');

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('offers no choice when nothing was found anywhere', () => {
    show(found({ local: [], people: [], discover: [] }));

    expect(screen.getByText('No results.')).toBeTruthy();
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });
});
