import { useT } from '@kromatv/module-sdk';
import { Box, Row, TableSkeleton, Text } from '@kromatv/ui/kit';
import { useAcquisitionApi } from './api.hook';
import { EmptyNote } from './empty-note.component';
import { FreeSearchForm, FreeTargetSwitch } from './free-search-form.component';
import { defaultTarget } from './free-search-target';
import { IndexerReportStrip } from './indexer-report';
import { ManualReleaseTable } from './manual-release-table.component';
import { Notice } from './notice.component';
import { type FreeSearchRunner, useFreeSearch } from './use-free-search.hook';
import { useManualGrab } from './use-manual-grab.hook';

function FreeSearchHeader({ search }: Readonly<{ search: FreeSearchRunner }>) {
  const t = useT();
  return (
    <Row wrap between gap={12} align="flex-start">
      <Box flex minW={160}>
        <Text variant="title" accessibilityRole="header">
          {t('requests.freeSearch')}
        </Text>
        <Text variant="meta" color="textDim" mt={2}>
          {t('requests.freeSearchHint')}
        </Text>
      </Box>
      <Box shrink={0}>
        <FreeTargetSwitch search={search} />
      </Box>
    </Row>
  );
}

interface ResultsProps {
  search: FreeSearchRunner;
  grab: ReturnType<typeof useManualGrab>;
  canGrab: boolean;
}

function Results({ search, grab, canGrab }: Readonly<ResultsProps>) {
  const t = useT();
  if (search.busy) {
    return <TableSkeleton rows={5} />;
  }
  if (!search.view) {
    return search.error ? null : (
      <EmptyNote
        icon="search"
        title={t('requests.freeSearchIdle')}
        hint={t('requests.freeSearchIdleHint')}
      />
    );
  }
  return (
    <Box gap={12}>
      <IndexerReportStrip indexers={search.view.indexers} />
      <ManualReleaseTable
        found={search.view}
        canGrab={canGrab}
        busy={grab.busy}
        onGrab={grab.grab}
      />
    </Box>
  );
}

/** A search in the admin's own words, scored against nothing: the title under
 *  another name, a season the request never covered, a film the library has
 *  never heard of. `title`, `kind` and `season` are only where it starts. */
export function RequestFreeSearch({
  title,
  kind,
  season,
  canGrab,
}: Readonly<{
  title: string;
  kind: 'movie' | 'show';
  season: number | null;
  canGrab: boolean;
}>) {
  const t = useT();
  const start = { query: title, target: defaultTarget(kind), season };
  const search = useFreeSearch(useAcquisitionApi(), start);
  const grab = useManualGrab();
  const grabbed = grab.grabbed && `${t('requests.grabbed')} ${grab.grabbed}`;
  return (
    <Box gap={14}>
      <FreeSearchHeader search={search} />
      <FreeSearchForm search={search} />
      <Notice tone="danger" text={search.error} />
      <Notice tone="danger" text={grab.error} />
      <Notice tone="success" text={grabbed} />
      <Results search={search} grab={grab} canGrab={canGrab} />
    </Box>
  );
}
