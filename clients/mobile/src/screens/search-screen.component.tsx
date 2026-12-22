import { useDebouncedValue } from '@kromatv/core/react';
import { Box, Field, styles, Text, typeSpec, useStyles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeptSearchResults } from '#mobile/components/kept-search-results.component';
import { SearchIdle } from '#mobile/components/search/search-idle.component';
import { TitleMatches } from '#mobile/components/search/title-matches.component';
import { SHORTEST_SEARCH, useTitleSearch } from '#mobile/components/search/title-search.hook';
import { useT } from '#mobile/lib/i18n';
import { contentWidth, useGutters } from '#mobile/lib/layout';
import { useServerReachable } from '#mobile/lib/offline/offline';
import { spacing, type } from '#mobile/lib/theme';

export default function SearchScreen() {
  const s = useStyles(sDefinition);
  const t = useT();
  const { top } = useSafeAreaInsets();
  const gutters = useGutters();
  const [typed, setTyped] = useState('');

  return (
    <Box style={[s.screen, { paddingTop: top + spacing.sm }]}>
      <Box style={[s.head, gutters.style]}>
        <Text style={s.title}>{t('nav.search')}</Text>
        <Box style={s.field}>
          <Field.Root
            label={t('search.placeholder')}
            hideLabel
            value={typed}
            onValueChange={setTyped}
          >
            <Field.Input icon="search" placeholder={t('search.placeholder')} />
          </Field.Root>
        </Box>
      </Box>
      <Answer typed={typed} />
    </Box>
  );
}

function Answer({ typed }: Readonly<{ typed: string }>) {
  const query = useDebouncedValue(typed.trim(), 300);
  const search = useTitleSearch(query);
  const reachable = useServerReachable();
  if (query.length < SHORTEST_SEARCH) {
    return <SearchIdle />;
  }
  return reachable ? <TitleMatches search={search} /> : <KeptSearchResults query={query} />;
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
  head: { gap: spacing.sm, pb: spacing.md },
  title: { ...type.display, fontSize: typeSpec.heading.size },
  field: { maxW: contentWidth.list },
});
