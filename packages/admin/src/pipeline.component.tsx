import type { ElementCounts, ElementRow, PipelineElements } from '@kromatv/client/pipeline';
import { Table, useAdminHost, useCap, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Callout,
  EmptyState,
  PageHeader,
  Row,
  styles,
  Surface,
  type TableColumn,
  useStyles,
} from '@kromatv/ui/kit';
import { useEffect, useRef, useState } from 'react';
import {
  useElementActions,
  usePipelinePause,
  usePipelineReloadEvents,
} from '#admin/pipeline-actions.hook';
import { PipelineDrawer } from '#admin/pipeline-drawer.component';
import {
  type PipelineFacets,
  PipelineFilters,
  type Tally,
} from '#admin/pipeline-filters.component';
import { PipelineFooter } from '#admin/pipeline-footer.component';
import { ElementRowView } from '#admin/pipeline-row.component';
import { ConsoleSearch, ConsoleSummary, useThrottledReload } from '#admin/table-console';
import { useSearchText } from '#admin/use-search-text.hook';

const PER_PAGE = 30;
const POLL_MS = 30000;

const COLUMNS: readonly TableColumn[] = [
  { min: 200 },
  { width: 198, from: 'md' },
  { width: 132 },
  { width: 64, from: 'md' },
];

const sDefinition = styles({ resumeFill: { bg: 'success/14', borderColor: 'success/40' } });

type ElementActions = ReturnType<typeof useElementActions>;

/** Every title the server prepares, with the state of each treatment it goes
 *  through: narrowed by state and kind, searched, paged, and opened in a sheet
 *  to run a stage again. Pausing and reprocessing need `settings.manage`. */
export function PipelineScreen() {
  const canManage = useCap('settings.manage');
  const list = usePipelineElements();
  usePipelineReloadEvents(useThrottledReload(list.reload));
  const pause = usePipelinePause();
  const actions = useElementActions({ allowed: canManage, reload: () => void list.reload() });
  const open = useElementSheet(list.data, actions);
  const tally = tallyOf(list.data?.counts);
  return (
    <>
      <PipelineHeader
        pause={canManage ? pause : null}
        typed={list.typed}
        onFind={list.find}
        tally={tally}
      />
      {pause.paused ? <PausedBanner /> : null}
      <PipelineFilters facets={list.facets} tally={tally} onNarrow={list.narrow} />
      <ElementsTable list={list} onOpen={open} onReprocess={actions.reprocess} />
    </>
  );
}

function tallyOf(counts: ElementCounts | undefined): Tally {
  const attention = counts ? counts.failed + counts.running + counts.pending : 0;
  return { ...counts, attention };
}

function usePipelineElements() {
  const { client } = useAdminHost();
  const search = useSearchText();
  const [facets, setFacets] = useState<PipelineFacets>({ status: 'attention', kind: 'all' });
  const [page, setPage] = useState(0);
  const { data, reload } = usePoll(
    ['admin', 'pipeline', 'elements', facets.status, facets.kind, search.q, page],
    () => client.pipeline.elements({ ...facets, q: search.q, page, limit: PER_PAGE }),
    POLL_MS,
  );
  const narrow = (change: Partial<PipelineFacets>) => {
    setFacets((was) => ({ ...was, ...change }));
    setPage(0);
  };
  const find = (text: string) => {
    search.setTyped(text);
    setPage(0);
  };
  return { data, reload, facets, narrow, typed: search.typed, find, page, setPage };
}

function useElementSheet(data: PipelineElements | null, actions: ElementActions) {
  const shown = useRef<ElementRow | null>(null);
  const { busy, reprocess, retryStage } = actions;
  useEffect(() => {
    const was = shown.current;
    if (!was) {
      return;
    }
    const fresh = data?.elements.find((e) => e.id === was.id) ?? was;
    shown.current = fresh;
    PipelineDrawer.update({ el: fresh, busy });
  }, [data, busy]);
  return (el: ElementRow) => {
    shown.current = el;
    void PipelineDrawer.call({
      el,
      busy,
      onReprocess: () => reprocess(el),
      onRetryStage: (stage) => retryStage(el, stage),
    }).finally(() => {
      shown.current = null;
    });
  };
}

interface HeaderProps {
  pause: ReturnType<typeof usePipelinePause> | null;
  typed: string;
  onFind: (text: string) => void;
  tally: Tally;
}

function PipelineHeader({ pause, typed, onFind, tally }: Readonly<HeaderProps>) {
  const t = useT();
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.pipelineTitle')}</PageHeader.Title>
        <PageHeader.Actions>
          <Row wrap minW={0} maxW="100%" gap={12}>
            {pause ? <PauseButton paused={pause.paused} onToggle={pause.toggle} /> : null}
            <ConsoleSearch
              value={typed}
              onChange={onFind}
              placeholder={t('pipeline.searchPlaceholder')}
            />
          </Row>
        </PageHeader.Actions>
      </PageHeader.Root>
      <ConsoleSummary
        total={tally.total ?? 0}
        totalLabel={t('pipeline.trackedLabel')}
        accent={tally.attention}
        accentLabel={t('pipeline.needActionLabel')}
      />
    </>
  );
}

function PauseButton({ paused, onToggle }: Readonly<{ paused: boolean; onToggle: () => void }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Button
      variant="glass"
      size="sm"
      icon={paused ? 'player-play' : 'player-pause'}
      label={t(paused ? 'pipeline.resume' : 'pipeline.pause')}
      onPress={onToggle}
      style={paused ? s.resumeFill : null}
    />
  );
}

function PausedBanner() {
  const t = useT();
  return (
    <Box mb={16}>
      <Callout.Root tone="accent" icon="player-pause">
        <Callout.Title>{t('pipeline.pausedBanner')}</Callout.Title>
      </Callout.Root>
    </Box>
  );
}

type ElementList = ReturnType<typeof usePipelineElements>;

interface TableProps {
  list: ElementList;
  onOpen: (el: ElementRow) => void;
  onReprocess: (el: ElementRow) => void;
}

function ElementsTable({ list, onOpen, onReprocess }: Readonly<TableProps>) {
  const t = useT();
  if (list.data?.elements.length === 0) {
    return <NoMatch />;
  }
  return (
    <Table.Root columns={COLUMNS}>
      <Table.Header>
        <Table.Column>{t('pipeline.colElement')}</Table.Column>
        <Table.Column>{t('pipeline.treatments')}</Table.Column>
        <Table.Column>{t('pipeline.colStatus')}</Table.Column>
        <Table.Cell />
      </Table.Header>
      {(list.data?.elements ?? []).map((el) => (
        <ElementRowView
          key={`${el.kind}-${el.id}`}
          el={el}
          onOpen={() => onOpen(el)}
          onReprocess={() => onReprocess(el)}
        />
      ))}
      <TableEnd list={list} />
    </Table.Root>
  );
}

function TableEnd({ list }: Readonly<{ list: ElementList }>) {
  const { data, page, setPage } = list;
  if (!data) {
    return null;
  }
  return (
    <PipelineFooter
      start={page * PER_PAGE}
      perPage={PER_PAGE}
      total={data.total}
      page={page}
      pages={data.pages}
      onPage={setPage}
    />
  );
}

function NoMatch() {
  const t = useT();
  return (
    <Surface elevated pad="none" border="border" py={28}>
      <EmptyState.Root icon="inbox">
        <EmptyState.Title>{t('pipeline.noMatch')}</EmptyState.Title>
      </EmptyState.Root>
    </Surface>
  );
}
