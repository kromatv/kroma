import type { DiscoverType } from '@kromatv/client/discovery';
import { useT } from '@kromatv/ui';
import { Box, classes, PageHeader, styles, useStyles } from '@kromatv/ui/kit';
import type { SearchScope } from '#web/features/requests/discover-search';
import { NoTitles } from '#web/features/requests/no-titles.component';
import { QueryField } from '#web/features/requests/search/query-field.component';
import { SearchHero } from '#web/features/requests/search/search-hero.component';
import { TypePicker } from '#web/features/requests/search/type-picker.component';
import { SearchResults } from '#web/features/requests/search-results.component';
import { SearchScopeSwitch } from '#web/features/requests/search-scope.component';
import { TrendingBrowse } from '#web/features/requests/trending.component';
import {
  type DiscoverSearchState,
  useDiscoverSearch,
  useTrending,
} from '#web/features/requests/use-discover-search.hook';
import { usePermission } from '#web/features/requests/use-permission.hook';

const sDefinition = styles({
  page: { minWidth: 0, pb: 80 },
  gutter: { paddingStart: 'var(--gutter-web)', paddingEnd: 'var(--gutter-web)' },
});

interface SearchPageProps {
  query: string;
  type: DiscoverType;
  scope: SearchScope;
  setQuery: (query: string) => void;
  setType: (type: DiscoverType) => void;
  setScope: (scope: SearchScope) => void;
}

interface SearchView extends SearchPageProps {
  state: DiscoverSearchState;
  canDiscover: boolean;
  searching: boolean;
}

function SearchFields({ query, type, canDiscover, setQuery, setType }: Readonly<SearchView>) {
  return (
    <Box row wrap align="center" gap={12} mt={24}>
      <QueryField query={query} onQueryChange={setQuery} />
      {canDiscover ? <TypePicker type={type} onTypeChange={setType} /> : null}
    </Box>
  );
}

function ScopeBar({ state, scope, canDiscover, searching, setScope }: Readonly<SearchView>) {
  if (!canDiscover || !searching) {
    return null;
  }
  const { loading, failed, local, discover } = state;
  const counts = loading || failed ? null : { library: local.length, discover: discover.length };
  return (
    <Box mt={16}>
      <SearchScopeSwitch scope={scope} counts={counts} onScopeChange={setScope} />
    </Box>
  );
}

function SearchBody({
  state,
  type,
  scope,
  canDiscover,
  searching,
  setScope,
}: Readonly<SearchView>) {
  const trending = useTrending({ enabled: canDiscover });
  if (searching) {
    return <SearchResults state={state} scope={scope} onScopeChange={setScope} />;
  }
  if (canDiscover) {
    return <TrendingBrowse entries={trending.entries} loading={trending.loading} type={type} />;
  }
  return <NoTitles title="discover.empty" />;
}

/** The search page: what is trending until something is typed, then what the library
 * holds of it and, for someone who may request, what the provider does. */
export function SearchPage(props: Readonly<SearchPageProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const canDiscover = usePermission('requests.create');
  const state = useDiscoverSearch(props.query, props.type);
  const view = { ...props, state, canDiscover, searching: props.query.trim().length > 0 };
  return (
    <main className={classes(s.page)}>
      <SearchHero>
        <PageHeader.Root>
          <PageHeader.Title>{t('discover.title')}</PageHeader.Title>
          <PageHeader.Subtitle>
            {t(canDiscover ? 'discover.subtitle' : 'discover.subtitleLocal')}
          </PageHeader.Subtitle>
        </PageHeader.Root>
        <SearchFields {...view} />
        <ScopeBar {...view} />
      </SearchHero>
      <div className={classes(s.gutter)}>
        <SearchBody {...view} />
      </div>
    </main>
  );
}
