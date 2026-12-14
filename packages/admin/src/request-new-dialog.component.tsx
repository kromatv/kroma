import { apiErrorText } from '@kromatv/client';
import type { DiscoverEntry, DiscoverType } from '@kromatv/client/discovery';
import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Callout,
  Dialog,
  EmptyState,
  Field,
  ListRow,
  Row,
  SegmentGroup,
  Skeleton,
  Spinner,
  Text,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { RequestResultRow } from '#admin/request-result-row.component';
import { type DiscoverSearch, useDiscoverSearch } from '#admin/use-discover-search.hook';

const PLACEHOLDERS = [0, 1, 2, 3];

interface DialogProps {
  open: boolean;
  onClose: () => void;
  onOpenRequest: (requestId: string) => void;
  onCreated: () => void;
}

function useRequestCreate({ onOpenRequest, onCreated }: Omit<DialogProps, 'open' | 'onClose'>) {
  const t = useT();
  const { client } = useAdminHost();
  const [adding, setAdding] = useState<number | null>(null);
  const [created, setCreated] = useState<Readonly<Record<number, string>>>({});
  const [made, setMade] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestIdOf = (entry: DiscoverEntry) => entry.requestId ?? created[entry.tmdbId] ?? null;
  const ask = (entry: DiscoverEntry) => {
    const existing = requestIdOf(entry);
    if (existing) {
      onOpenRequest(existing);
      return;
    }
    setAdding(entry.tmdbId);
    setError(null);
    void client.requests
      .create({ kind: entry.kind, tmdbId: entry.tmdbId, seasons: null })
      .then((req) => {
        setCreated((was) => ({ ...was, [entry.tmdbId]: req.id }));
        setMade(entry.title);
        onCreated();
      })
      .catch((cause: unknown) => setError(apiErrorText(cause, t('requests.actionFailed'))))
      .finally(() => setAdding(null));
  };
  return { adding, made, error, requestIdOf, ask };
}

type RequestCreate = ReturnType<typeof useRequestCreate>;

interface SearchProps {
  query: string;
  scope: DiscoverType;
  busy: boolean;
  onQuery: (query: string) => void;
  onScope: (scope: DiscoverType) => void;
}

function ScopeSwitch({ scope, onScope }: Readonly<Pick<SearchProps, 'scope' | 'onScope'>>) {
  const t = useT();
  return (
    <Box shrink={0}>
      <SegmentGroup.Root
        value={scope}
        onValueChange={onScope}
        label={t('requests.newRequestScope')}
      >
        <SegmentGroup.Item value="all">
          <SegmentGroup.Label>{t('requests.ledgerAll')}</SegmentGroup.Label>
        </SegmentGroup.Item>
        <SegmentGroup.Item value="movie">
          <SegmentGroup.Label>{t('requests.targetMovie')}</SegmentGroup.Label>
        </SegmentGroup.Item>
        <SegmentGroup.Item value="tv">
          <SegmentGroup.Label>{t('requests.scopeShows')}</SegmentGroup.Label>
        </SegmentGroup.Item>
      </SegmentGroup.Root>
    </Box>
  );
}

function RequestSearch({ query, scope, busy, onQuery, onScope }: Readonly<SearchProps>) {
  const t = useT();
  return (
    <Row wrap gap={10} align="center" mt={10}>
      <Box flex minW={200}>
        <Field.Root
          label={t('requests.newRequestLabel')}
          hideLabel
          value={query}
          onValueChange={onQuery}
        >
          <Field.Input icon="search" placeholder={t('requests.newRequestPlaceholder')} />
        </Field.Root>
      </Box>
      <ScopeSwitch scope={scope} onScope={onScope} />
      <Box w={16} shrink={0}>
        {busy ? <Spinner size={16} /> : null}
      </Box>
    </Row>
  );
}

function RequestNotices({ error, made }: Readonly<{ error: string | null; made: string | null }>) {
  const t = useT();
  return (
    <>
      {error ? (
        <Callout.Root tone="danger">
          <Callout.Title>{error}</Callout.Title>
        </Callout.Root>
      ) : null}
      {made ? (
        <Callout.Root tone="success">
          <Callout.Title>{t('requests.newRequestMade', { title: made })}</Callout.Title>
        </Callout.Root>
      ) : null}
    </>
  );
}

function ResultsSkeleton() {
  return (
    <Box gap={8}>
      {PLACEHOLDERS.map((row) => (
        <Skeleton key={row} w="100%" h={92} radius="xl" />
      ))}
    </Box>
  );
}

function RequestResults({
  search,
  create,
}: Readonly<{ search: DiscoverSearch; create: RequestCreate }>) {
  const t = useT();
  if (search.short) {
    return (
      <EmptyState.Root icon="search">
        <EmptyState.Title>{t('requests.newRequestIdle')}</EmptyState.Title>
        <EmptyState.Hint>{t('requests.newRequestHint')}</EmptyState.Hint>
      </EmptyState.Root>
    );
  }
  if (search.results === null) {
    return search.busy ? <ResultsSkeleton /> : null;
  }
  if (search.results.length === 0) {
    return (
      <EmptyState.Root icon="search">
        <EmptyState.Title>{t('requests.newRequestNothing')}</EmptyState.Title>
      </EmptyState.Root>
    );
  }
  return <ResultList results={search.results} create={create} />;
}

interface ResultListProps {
  results: readonly DiscoverEntry[];
  create: RequestCreate;
}

function ResultList({ results, create }: Readonly<ResultListProps>) {
  return (
    <ListRow.Group>
      {results.map((entry) => (
        <RequestResultRow
          key={`${entry.kind}-${entry.tmdbId}`}
          entry={entry}
          requestId={create.requestIdOf(entry)}
          busy={create.adding === entry.tmdbId}
          onPick={() => create.ask(entry)}
        />
      ))}
    </ListRow.Group>
  );
}

function useNewRequest(ends: Pick<DialogProps, 'onOpenRequest' | 'onCreated'>) {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<DiscoverType>('all');
  const search = useDiscoverSearch({
    needle: query,
    scope,
    enabled: true,
    failed: 'requests.searchFailed',
  });
  const create = useRequestCreate(ends);
  return { query, onQuery: setQuery, scope, onScope: setScope, search, create };
}

export function NewRequestDialog({ open, onClose, ...ends }: Readonly<DialogProps>) {
  const t = useT();
  const { search, create, ...asked } = useNewRequest(ends);
  return (
    <Dialog.Root open={open} onClose={onClose} width="lg" title={t('requests.newRequest')}>
      <Dialog.Header>
        <Text variant="title" accessibilityRole="header">
          {t('requests.newRequest')}
        </Text>
        <RequestSearch {...asked} busy={search.busy} />
      </Dialog.Header>
      <Dialog.Panel>
        <Box gap={12}>
          <RequestNotices error={create.error ?? search.error} made={create.made} />
          <RequestResults search={search} create={create} />
        </Box>
      </Dialog.Panel>
      <Dialog.Footer>
        <Dialog.Actions>
          <Button variant="ghost" label={t('common.close')} onPress={onClose} />
        </Dialog.Actions>
      </Dialog.Footer>
    </Dialog.Root>
  );
}
