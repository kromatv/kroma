// The discovery page: browse trending titles or search across the local
// library + TMDB (Overseerr-style). A prominent search hero, trending rails as
// the empty state, and counted result grids. TMDB is gated on requests.create.

import { hasPermission } from '@kromatv/client/accounts';
import type { DiscoverType } from '@kromatv/client/discovery';
import { useT } from '@kromatv/ui';
import {
  Box,
  classes,
  Icon,
  InputGroup,
  PageHeader,
  Select,
  styles,
  useStyles,
} from '@kromatv/ui/kit';
import type { SearchScope } from '#web/features/requests/discover-search';
import { NoTitles } from '#web/features/requests/no-titles.component';
import { SearchResults } from '#web/features/requests/search-results.component';
import { SearchScopeSwitch } from '#web/features/requests/search-scope.component';
import { TrendingBrowse } from '#web/features/requests/trending.component';
import {
  type DiscoverSearchState,
  useDiscoverSearch,
  useTrending,
} from '#web/features/requests/use-discover-search.hook';
import { useAuth } from '#web/shared/lib/providers/auth';

const TYPES: {
  value: DiscoverType;
  labelKey: 'discover.typeAll' | 'discover.movies' | 'discover.shows';
}[] = [
  { value: 'all', labelKey: 'discover.typeAll' },
  { value: 'movie', labelKey: 'discover.movies' },
  { value: 'tv', labelKey: 'discover.shows' },
];

const GUTTER = { paddingStart: 'var(--gutter-web)', paddingEnd: 'var(--gutter-web)' } as const;

const sDefinition = styles({
  searchBox: { width: '100%', maxWidth: 672 },
  scopeBar: { mt: 16 },
  page: { minWidth: 0, pb: 80 },
  gutter: GUTTER,
  hero: { ...GUTTER, position: 'relative', pt: 36 },
  washClip: { fill: true, overflow: 'hidden', pointerEvents: 'none' },
  wash: {
    position: 'absolute',
    start: 0,
    end: 0,
    top: -80,
    height: 288,
    backgroundImage:
      'radial-gradient(48% 60% at 28% 20%, color-mix(in srgb, var(--kroma-accent-wash) 10%, transparent), transparent 70%)',
  },
  aboveWash: { position: 'relative' },
});

const typeOf = (value: string): DiscoverType =>
  TYPES.find((tp) => tp.value === value)?.value ?? 'all';

function TypePicker({
  type,
  setType,
}: Readonly<{ type: DiscoverType; setType: (t: DiscoverType) => void }>) {
  const t = useT();
  return (
    <Box w={{ base: '100%', md: 200 }}>
      <Select.Root
        label={t('discover.typeLabel')}
        value={type}
        onValueChange={(next) => setType(typeOf(next))}
      >
        <Select.Trigger block size="md" />
        {TYPES.map((tp) => (
          <Select.Item key={tp.value} value={tp.value} label={t(tp.labelKey)} />
        ))}
      </Select.Root>
    </Box>
  );
}

interface SearchBodyProps {
  searching: boolean;
  canDiscover: boolean;
  type: DiscoverType;
  state: DiscoverSearchState;
  scope: SearchScope;
  setScope: (scope: SearchScope) => void;
}

function SearchBody({
  searching,
  canDiscover,
  type,
  state,
  scope,
  setScope,
}: Readonly<SearchBodyProps>) {
  const trending = useTrending(canDiscover);
  if (searching) {
    return <SearchResults state={state} scope={scope} onScopeChange={setScope} />;
  }
  if (canDiscover) {
    return <TrendingBrowse entries={trending.entries} loading={trending.loading} type={type} />;
  }
  return <NoTitles title="discover.empty" />;
}

const scopeCounts = (state: DiscoverSearchState) =>
  state.loading ? null : { library: state.local.length, discover: state.discover.length };

export function SearchPage({
  query,
  type,
  scope,
  setQuery,
  setType,
  setScope,
}: Readonly<{
  query: string;
  type: DiscoverType;
  scope: SearchScope;
  setQuery: (q: string) => void;
  setType: (t: DiscoverType) => void;
  setScope: (scope: SearchScope) => void;
}>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const { user } = useAuth();
  const canDiscover = !!user && hasPermission(user, 'requests.create');
  const state = useDiscoverSearch(query, type);
  const searching = query.trim().length > 0;

  return (
    <main className={classes(s.page)}>
      <div className={classes(s.hero)}>
        <div className={classes(s.washClip)}>
          <div className={classes(s.wash)} />
        </div>
        <div className={classes(s.aboveWash)}>
          <PageHeader.Root>
            <PageHeader.Title>{t('discover.title')}</PageHeader.Title>
            <PageHeader.Subtitle>
              {canDiscover ? t('discover.subtitle') : t('discover.subtitleLocal')}
            </PageHeader.Subtitle>
          </PageHeader.Root>

          <Box row wrap align="center" gap={12} mt={24}>
            <InputGroup.Root size="md" label={t('discover.title')} style={s.searchBox}>
              <InputGroup.Addon>
                <Icon name="search" size={20} color="textDim" />
              </InputGroup.Addon>
              <InputGroup.Input
                type="search"
                value={query}
                onValueChange={setQuery}
                placeholder={t('discover.placeholder')}
              />
              {query ? (
                <InputGroup.Addon align="inline-end">
                  <InputGroup.IconButton
                    icon="x"
                    label={t('common.clear')}
                    onPress={() => setQuery('')}
                  />
                </InputGroup.Addon>
              ) : null}
            </InputGroup.Root>

            {canDiscover ? <TypePicker type={type} setType={setType} /> : null}
          </Box>

          {canDiscover && searching ? (
            <Box style={s.scopeBar}>
              <SearchScopeSwitch
                scope={scope}
                counts={scopeCounts(state)}
                onScopeChange={setScope}
              />
            </Box>
          ) : null}
        </div>
      </div>

      <div className={classes(s.gutter)}>
        <SearchBody
          searching={searching}
          canDiscover={canDiscover}
          type={type}
          state={state}
          scope={scope}
          setScope={setScope}
        />
      </div>
    </main>
  );
}
