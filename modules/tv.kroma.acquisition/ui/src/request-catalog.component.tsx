import type { SearchScope } from '@kromatv/client/requests';
import { useT } from '@kromatv/module-sdk';
import { Button, Callout, Row, Skeleton } from '@kromatv/ui/kit';
import { RequestLedger } from './request-ledger.component';
import type { CoverageEdit } from './use-coverage-edit.hook';
import type { SearchRunner } from './use-release-search.hook';
import type { RequestCatalog as Catalog } from './use-request-catalog.hook';

function FilmSearch({
  busy,
  onSearch,
}: Readonly<{ busy: boolean; onSearch: (scope: SearchScope) => void }>) {
  const t = useT();
  return (
    <Row wrap gap={10}>
      <Button
        icon="search"
        label={t('requests.searchNow')}
        loading={busy}
        onPress={() => onSearch({ scope: 'movie' })}
      />
    </Row>
  );
}

interface RequestCatalogProps {
  kind: 'movie' | 'show';
  catalog: Catalog;
  coverage: CoverageEdit;
  search: SearchRunner;
}

function ShowCatalog({ catalog, coverage, search }: Readonly<Omit<RequestCatalogProps, 'kind'>>) {
  if (!catalog.ledger) {
    return <Skeleton w="100%" h={220} radius="xl" />;
  }
  return (
    <RequestLedger
      catalog={catalog}
      ledger={catalog.ledger}
      draft={coverage.draft}
      onDraft={coverage.change}
      onSearch={search.run}
    />
  );
}

/** What was asked for, and the searches that start from it: one button for a
 *  film, the ledger of its seasons for a show. */
export function RequestCatalog({ kind, ...show }: Readonly<RequestCatalogProps>) {
  const t = useT();
  const { catalog, search } = show;
  if (catalog.failure) {
    return (
      <Callout.Root tone="danger">
        <Callout.Title>{t('requests.ledgerFailed')}</Callout.Title>
        <Callout.Detail>{catalog.failure.message}</Callout.Detail>
      </Callout.Root>
    );
  }
  if (kind === 'movie') {
    return <FilmSearch busy={search.state.busy} onSearch={search.run} />;
  }
  return <ShowCatalog {...show} />;
}
