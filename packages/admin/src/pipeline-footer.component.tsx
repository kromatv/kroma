import { TABULAR } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Button, Divider, Legend, Row, Text } from '@kromatv/ui/kit';

interface FooterProps {
  start: number;
  perPage: number;
  total: number;
  page: number;
  pages: number;
  onPage: (page: number) => void;
}

/** Under the pipeline table: which rows are shown out of how many, what each
 *  dot colour means, and the previous and next pages when there are more than
 *  one. */
export function PipelineFooter({
  start,
  perPage,
  total,
  page,
  pages,
  onPage,
}: Readonly<FooterProps>) {
  const last = Math.min(start + perPage, total);
  return (
    <>
      <Divider color="tint/6" />
      <Row between wrap gap={16} px={20} py={14} bg="bg">
        <Row wrap gap={16} shrink={1} minW={0}>
          <Text variant="meta" color="textDim" style={TABULAR}>
            {(start + 1).toLocaleString()}–{last.toLocaleString()} / {total.toLocaleString()}
          </Text>
          <DotLegend />
        </Row>
        {pages > 1 ? <PageSteps page={page} pages={pages} onPage={onPage} /> : null}
      </Row>
    </>
  );
}

function PageSteps({
  page,
  pages,
  onPage,
}: Readonly<Pick<FooterProps, 'page' | 'pages' | 'onPage'>>) {
  const t = useT();
  return (
    <Row gap={10}>
      <Button
        variant="glass"
        size="sm"
        icon="chevron-left"
        label={t('pipeline.prev')}
        onPress={() => onPage(page - 1)}
        disabled={page <= 0}
      />
      <Text variant="meta" color="textDim" style={TABULAR}>
        {t('pipeline.page')} {page + 1} / {pages.toLocaleString()}
      </Text>
      <Button
        variant="glass"
        size="sm"
        iconRight="chevron-right"
        label={t('pipeline.next')}
        onPress={() => onPage(page + 1)}
        disabled={page >= pages - 1}
      />
    </Row>
  );
}

function DotLegend() {
  const t = useT();
  return (
    <Legend.Root shrink={1} minW={0}>
      <Legend.Item color="success">{t('pipeline.st.done')}</Legend.Item>
      <Legend.Item color="accent">{t('pipeline.st.running')}</Legend.Item>
      <Legend.Item color="tint/30">{t('pipeline.st.pending')}</Legend.Item>
      <Legend.Item color="danger">{t('pipeline.st.failed')}</Legend.Item>
    </Legend.Root>
  );
}
