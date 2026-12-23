import type { ElementCounts, ElementRow, PipelineElements } from '@kromatv/client/pipeline';
import { Table, useAdminHost, useCap, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import {
  Box,
  Button,
  Callout,
  styles,
  Surface,
  type TableColumn,
  useBreakpoint,
  useStyles,
} from '@kromatv/ui/kit';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { ConsoleHeader } from '#admin/shared/console/console-header.component';
import { ConsoleToolbar } from '#admin/shared/console/console-toolbar.component';
import { type PageAction, PageActions } from '#admin/shared/console/page-actions.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';
import { Polled } from '#admin/shared/page/poll-status.component';
import {
  useElementActions,
  usePipelinePause,
  usePipelineReloadEvents,
} from '#admin/features/pipeline/pipeline-actions.hook';
import { PipelineDrawer } from '#admin/features/pipeline/pipeline-drawer.component';
import {
  FIRST_FACETS,
  type PipelineFacets,
  PipelineFilters,
  type Tally,
} from '#admin/features/pipeline/pipeline-filters.component';
import { PipelineFooter } from '#admin/features/pipeline/pipeline-footer.component';
import { ElementRowView } from '#admin/features/pipeline/pipeline-row.component';
import {
  ConsoleSearch,
  ConsoleSummary,
  useThrottledReload,
} from '#admin/shared/console/table-console';
import { useSearchText } from '#admin/shared/console/use-search-text.hook';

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
  const open = useElementSheet(list.poll.data, actions);
  const tally = tallyOf(list.poll.data?.counts);
  const search = <PipelineSearch typed={list.typed} onFind={list.find} />;
  return (
    <>
      <PipelineHeader pause={canManage ? pause : null} search={search} tally={tally} />
      {pause.paused ? <PausedBanner /> : null}
      <PipelineToolbar
        pause={canManage ? pause : null}
        search={search}
        tally={tally}
        facets={list.facets}
        onNarrow={list.narrow}
      />
      <Polled poll={list.poll}>
        {(data) => (
          <ElementsTable data={data} list={list} onOpen={open} onReprocess={actions.reprocess} />
        )}
      </Polled>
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
  const [facets, setFacets] = useState<PipelineFacets>(FIRST_FACETS);
  const [page, setPage] = useState(0);
  const { reload, ...poll } = usePoll(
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
  return { poll, reload, facets, narrow, typed: search.typed, find, page, setPage };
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

type Pause = ReturnType<typeof usePipelinePause> | null;

interface HeaderProps {
  pause: Pause;
  search: ReactNode;
  tally: Tally;
}

function PipelineHeader({ pause, search, tally }: Readonly<HeaderProps>) {
  const t = useT();
  const phone = useBreakpoint() === 'base';
  return (
    <>
      <ConsoleHeader
        title={t('admin.pipelineTitle')}
        aside={
          phone ? null : (
            <>
              {pause ? <PauseButton paused={pause.paused} onToggle={pause.toggle} /> : null}
              {search}
            </>
          )
        }
      />
      <ConsoleSummary
        total={tally.total ?? 0}
        totalLabel={t('pipeline.trackedLabel')}
        accent={tally.attention}
        accentLabel={t('pipeline.needActionLabel')}
      />
    </>
  );
}

interface ToolbarProps extends HeaderProps {
  facets: PipelineFacets;
  onNarrow: (change: Partial<PipelineFacets>) => void;
}

function PipelineToolbar({ pause, search, tally, facets, onNarrow }: Readonly<ToolbarProps>) {
  const t = useT();
  const phone = useBreakpoint() === 'base';
  const action: PageAction | null = pause && {
    label: t(pause.paused ? 'pipeline.resume' : 'pipeline.pause'),
    icon: pause.paused ? 'player-play' : 'player-pause',
    onPress: pause.toggle,
  };
  return (
    <Box mb={16}>
      <ConsoleToolbar
        search={phone ? search : null}
        filters={<PipelineFilters facets={facets} tally={tally} onNarrow={onNarrow} />}
        actions={phone && action ? <PageActions more={[action]} /> : null}
      />
    </Box>
  );
}

function PipelineSearch({
  typed,
  onFind,
}: Readonly<{ typed: string; onFind: (text: string) => void }>) {
  const t = useT();
  return (
    <ConsoleSearch value={typed} onChange={onFind} placeholder={t('pipeline.searchPlaceholder')} />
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

interface TableProps {
  data: PipelineElements;
  list: Pick<ReturnType<typeof usePipelineElements>, 'page' | 'setPage'>;
  onOpen: (el: ElementRow) => void;
  onReprocess: (el: ElementRow) => void;
}

function ElementsTable({ data, list, onOpen, onReprocess }: Readonly<TableProps>) {
  const t = useT();
  if (data.elements.length === 0) {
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
      {data.elements.map((el) => (
        <ElementRowView
          key={`${el.kind}-${el.id}`}
          el={el}
          onOpen={() => onOpen(el)}
          onReprocess={() => onReprocess(el)}
        />
      ))}
      <TableEnd data={data} list={list} />
    </Table.Root>
  );
}

function TableEnd({ data, list }: Readonly<Pick<TableProps, 'data' | 'list'>>) {
  return (
    <PipelineFooter
      start={list.page * PER_PAGE}
      perPage={PER_PAGE}
      total={data.total}
      page={list.page}
      pages={data.pages}
      onPage={list.setPage}
    />
  );
}

function NoMatch() {
  return (
    <Surface elevated pad="none" border="border" py={28}>
      <EmptyNote size="sm" icon="inbox" title="pipeline.noMatch" />
    </Surface>
  );
}
