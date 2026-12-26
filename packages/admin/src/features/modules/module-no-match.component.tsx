import { useT } from '@kromatv/ui';
import { EmptyState } from '@kromatv/ui/kit';

/** Nothing matches the search `query`. */
export function NoMatch({ query }: Readonly<{ query: string }>) {
  const t = useT();
  return (
    <EmptyState.Root size="sm" icon="search">
      <EmptyState.Title>{t('admin.modulesEmptySearch', { query: query.trim() })}</EmptyState.Title>
    </EmptyState.Root>
  );
}
