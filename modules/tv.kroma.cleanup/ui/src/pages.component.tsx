import { Pagination, Row } from '@kromatv/ui/kit';
import type { Paged } from './use-pages.hook';

interface PagesProps {
  pages: Pick<Paged<unknown>, 'page' | 'pageCount' | 'onPage'>;
  label: string;
}

/** The pager under a list, once it has more than one page. */
export function Pages({ pages: { page, pageCount, onPage }, label }: Readonly<PagesProps>) {
  if (pageCount === 1) {
    return null;
  }
  return (
    <Row justify="flex-end">
      <Pagination.Root
        page={page}
        pageCount={pageCount}
        onPageChange={onPage}
        label={label}
        size="sm"
      />
    </Row>
  );
}
