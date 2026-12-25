import { styles } from '@kromatv/ui/kit';
import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { ListRow } from '@kromatv/ui/kit/molecules/list-row';
import { useState } from 'react';
import { FilterChips } from '#site/components/filter-chips.component';
import { NothingListed } from '#site/components/nothing-listed.component';
import { ProgressRow } from '#site/components/progress-row.component';
import { RouteLink } from '#site/components/route-link.component';
import { SearchField } from '#site/components/search-field.component';
import { UnsentBadge } from '#site/components/unsent-badge.component';
import { workSummary } from '#site/lib/completion';
import { counted } from '#site/lib/counted';
import { sectionFilters } from '#site/lib/filter-choices';
import {
  listedNamespaces,
  type NamespaceFilter,
  namespaceCounts,
} from '#site/lib/namespace-filter';
import { projectParams } from '#site/lib/project-id';
import type { LocaleView, NamespaceSummary } from '#site/lib/views';

const WORDS = {
  noMatch: 'No section matches',
  empty: 'Nothing to do here',
  showAll: 'Show every section',
};

function SectionRow({
  namespace,
  view,
}: Readonly<{ namespace: NamespaceSummary; view: LocaleView }>) {
  const { file, drafts } = namespace;
  const facts = {
    title: file,
    badges: drafts > 0 ? <UnsentBadge drafts={drafts} /> : null,
    hint: workSummary(namespace.states) ?? 'All translated',
    progress: namespace.progress,
    stage: view.locale.stage,
  };
  const params = { ...projectParams(view.project.id), locale: view.locale.language.tag };
  return (
    <ProgressRow facts={facts}>
      {(parts) => (
        <RouteLink to="/$owner/$repo/$locale/$" params={{ ...params, _splat: file }}>
          {parts}
        </RouteLink>
      )}
    </ProgressRow>
  );
}

const s = styles({ search: { w: '100%', '@md': { w: 280 } } });

function Heading({
  count,
  query,
  onQueryChange,
}: Readonly<{ count: number; query: string; onQueryChange: (next: string) => void }>) {
  return (
    <Row gap={12} wrap align="center" between>
      <Text variant="h2">{counted(count, 'section')}</Text>
      <Box style={s.search}>
        <SearchField
          label="Find a section"
          placeholder="Find a section"
          value={query}
          onValueChange={onQueryChange}
        />
      </Box>
    </Row>
  );
}

/** The sections of a language, with a search and filters that count what each lists; every row links to its messages. */
export function SectionList({ view }: Readonly<{ view: LocaleView }>) {
  const [filter, setFilter] = useState<NamespaceFilter>('all');
  const [query, setQuery] = useState('');
  const shown = listedNamespaces(view.namespaces, filter, query);
  const reset = () => {
    setFilter('all');
    setQuery('');
  };
  return (
    <Column gap={14}>
      <Heading count={view.namespaces.length} query={query} onQueryChange={setQuery} />
      <FilterChips
        label="Show sections"
        value={filter}
        onValueChange={setFilter}
        choices={sectionFilters(namespaceCounts(view.namespaces))}
      />
      {shown.length === 0 ? <NothingListed query={query} words={WORDS} onShowAll={reset} /> : null}
      <ListRow.Group>
        {shown.map((namespace) => (
          <SectionRow key={namespace.file} namespace={namespace} view={view} />
        ))}
      </ListRow.Group>
    </Column>
  );
}
