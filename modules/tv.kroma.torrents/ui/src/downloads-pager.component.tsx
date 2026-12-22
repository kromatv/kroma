import { useT } from '@kromatv/module-sdk';
import { Pagination, Row, Text } from '@kromatv/ui/kit';
import type { PageView } from './schemas';
import type { DownloadsTable } from './use-downloads-table.hook';

/** Which rows of the queue are on screen, and the way to the others. */
export function DownloadsPager({
  at,
  table,
}: Readonly<{ at: PageView; table: DownloadsTable['table'] }>) {
  const t = useT();
  const before = (at.page - 1) * at.perPage;
  return (
    <Row between wrap gap={12} mt={16}>
      <Text variant="meta" color="text/40">
        {t('downloads.pageOf', {
          first: String(before + 1),
          last: String(Math.min(before + at.perPage, at.total)),
          total: String(at.total),
        })}
      </Text>
      <Pagination.Root
        page={at.page}
        pageCount={Math.max(1, table.getPageCount())}
        onPageChange={(next) => table.setPageIndex(next - 1)}
        label={t('admin.downloadsTitle')}
        size="sm"
      />
    </Row>
  );
}
