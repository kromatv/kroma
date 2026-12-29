import type { DiscoverEntry } from '@kromatv/client/discovery';
import type { PersonHit, SearchHit } from '@kromatv/client/media';
import { I18nProvider } from '@kromatv/ui';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import type { SearchScope } from './discover-search';
import { discoverFilm, heldShow } from './requests.fixture';
import type { DiscoverSearchState } from './use-discover-search.hook';

const artwork = { posterFor: () => null, showPosterFor: () => null };

vi.mock('#web/shared/lib/providers/auth', () => ({
  useAuth: () => ({ client: { media: { artwork } } }),
}));
vi.mock('#web/features/requests/discover-card.component', () => ({
  DiscoverCard: ({ entry }: { entry: DiscoverEntry }) => <p>{entry.title}</p>,
}));
vi.mock('#web/shared/ui/posters/poster.component', () => ({
  Poster: ({ title }: { title: string }) => <p>{title}</p>,
}));
vi.mock('#web/shared/ui/navigation/route-link.component', () => ({
  RouteLink: ({ children }: { children?: ReactNode }) => <a href="/people">{children}</a>,
}));
vi.mock('#web/shared/ui/posters/tile-grid.component', () => ({
  TileGrid: ({ children }: { children: (width: number) => ReactNode }) => (
    <div>{children(160)}</div>
  ),
}));

const { SearchResults } = await import('./search-results.component');

const OWNED: SearchHit = { type: 'movie', item: mediaItem({ id: 'm1', title: 'Dune' }) };
const PERSON: PersonHit = { name: 'Denis Villeneuve', titles: 1 };
const MISSING = discoverFilm();

function found(over: Partial<DiscoverSearchState> = {}): DiscoverSearchState {
  return {
    loading: false,
    discovering: false,
    failed: false,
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

describe('the search results', () => {
  it('shows the library and what it could request everywhere', () => {
    show(found());

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('Denis Villeneuve')).toBeTruthy();
    expect(screen.getByText('Dune (1984)')).toBeTruthy();
  });

  it('shows a film and a show of the library side by side, and counts them', () => {
    show(found({ local: [OWNED, { type: 'show', show: heldShow() }], people: [], discover: [] }));

    expect(screen.getByRole('heading', { name: /^In your library\s*2$/ })).toBeTruthy();
    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.getByText('Silo')).toBeTruthy();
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

  it('offers what could be requested when the library holds nothing', () => {
    const onScopeChange = show(found({ local: [], people: [] }), 'library');

    fireEvent.click(screen.getByRole('button', { name: 'See the title to discover' }));

    expect(screen.getByText('Nothing in your library')).toBeTruthy();
    expect(onScopeChange).toHaveBeenCalledWith('discover');
  });

  it('offers the library when there is nothing new to request', () => {
    const onScopeChange = show(found({ discover: [] }), 'discover');

    fireEvent.click(screen.getByRole('button', { name: 'See the results in your library' }));

    expect(screen.getByText('Nothing new to discover')).toBeTruthy();
    expect(onScopeChange).toHaveBeenCalledWith('library');
  });

  it('shows a viewer who cannot request the library, whatever the scope', () => {
    show(found({ discover: [], canDiscover: false }), 'discover');

    expect(screen.getByText('Dune')).toBeTruthy();
    expect(screen.queryByText('Nothing new to discover')).toBeNull();
  });

  it('draws neither a title nor a verdict while it looks', () => {
    show(found({ loading: true, local: [], people: [], discover: [] }));

    expect(screen.queryByText('No results.')).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('shows what the library holds while the provider looks', () => {
    show(found({ discovering: true, discover: [] }));

    expect(screen.getByText('Dune')).toBeTruthy();
  });

  it('gives no verdict before the provider has answered', () => {
    show(found({ discovering: true, local: [], people: [], discover: [] }));

    expect(screen.queryByText('No results.')).toBeNull();
  });

  it('says nothing was found when no part holds anything', () => {
    show(found({ local: [], people: [], discover: [] }));

    expect(screen.getByText('No results.')).toBeTruthy();
    expect(screen.queryByText('Search failed')).toBeNull();
  });

  it('says the search failed above what one part still found', () => {
    show(found({ failed: true, local: [], people: [] }));

    expect(screen.getByText('Search failed')).toBeTruthy();
    expect(screen.getByText('Dune (1984)')).toBeTruthy();
  });

  it.each(['all', 'library'] as const)(
    'gives no verdict on %s when a failed search found nothing there',
    (scope) => {
      show(found({ failed: true, local: [], people: [], discover: [] }), scope);

      expect(screen.getByText('Search failed')).toBeTruthy();
      expect(screen.queryByText('No results.')).toBeNull();
      expect(screen.queryByText('Nothing in your library')).toBeNull();
    },
  );
});
