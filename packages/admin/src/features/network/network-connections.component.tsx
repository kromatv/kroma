import type { Flow, FlowsView, Rule } from '@kromatv/client/network';
import { useDebouncedValue } from '@kromatv/core/react';
import type { MessageKey } from '@kromatv/i18n';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Pagination, Row, TableSkeleton } from '@kromatv/ui/kit';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useCallerName } from '#admin/shared/network/network-callers.hook';
import { FlowFiltersBar } from '#admin/features/network/network-flow-filters.component';
import { FlowList } from '#admin/features/network/network-flow-list.component';
import { FlowTable } from '#admin/shared/network/network-flow-table.component';
import { useStepAtLeast } from '#admin/shared/console/step-at-least.hook';
import {
  callerChoices,
  FIRST_FLOW_PAGE,
  type FlowFilters,
  type FlowPosition,
  flowPageCount,
  flowPositionAt,
  flowQuery,
  NO_FLOW_FILTERS,
  purposeChoices,
} from '#admin/shared/network/network-flows';
import { NetworkLoadFailed } from '#admin/shared/network/network-load-failed.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const FLOW_POLL_MS = 3000;
const HOST_SEARCH_DEBOUNCE_MS = 250;
const RULES_POLL_MS = 60000;
const PAUSED = 0;
const NO_FLOWS: FlowsView = { flows: [], total: 0 };

interface EmptyWords {
  title: MessageKey;
  hint: MessageKey;
}

const NOTHING_YET: EmptyWords = { title: 'network.flowsEmpty', hint: 'network.flowsEmptyHint' };
const NO_MATCH: EmptyWords = { title: 'network.flowsNoMatch', hint: 'network.flowsNoMatchHint' };

function isFiltered(filters: FlowFilters): boolean {
  return Boolean(
    filters.caller || filters.purpose || filters.host.trim() || filters.verdict !== 'all',
  );
}

interface JournalAsk {
  filters: FlowFilters;
  position: FlowPosition;
  live: boolean;
}

function useJournal({ filters, position, live }: JournalAsk) {
  const { client } = useAdminHost();
  const host = useDebouncedValue(filters.host, HOST_SEARCH_DEBOUNCE_MS);
  const query = flowQuery({ ...filters, host }, position);
  return useQuery({
    // Outside ['admin']: the console's event refresh would otherwise tick a paused journal.
    queryKey: ['network', 'flows', query],
    queryFn: () => client.network.flows(query),
    refetchInterval: live && position.page === 1 ? FLOW_POLL_MS : PAUSED,
    placeholderData: keepPreviousData,
    staleTime: 0,
  });
}

function useFlowRules() {
  const { client } = useAdminHost();
  const { data } = usePoll(
    ['admin', 'network', 'rules'],
    () => client.network.rules(),
    RULES_POLL_MS,
  );
  return { rules: data?.rules ?? [], declared: data?.purposes ?? [] };
}

function FlowsEmpty({ filtered }: Readonly<{ filtered: boolean }>) {
  const words = filtered ? NO_MATCH : NOTHING_YET;
  return <EmptyNote icon="world" title={words.title} hint={words.hint} />;
}

interface FlowJournalProps {
  flows: readonly Flow[];
  rules: readonly Rule[];
}

function FlowJournal({ flows, rules }: Readonly<FlowJournalProps>) {
  const table = useStepAtLeast('lg');
  if (flows.length === 0) {
    return null;
  }
  return table ? <FlowTable flows={flows} rules={rules} /> : <FlowList flows={flows} />;
}

interface FlowPagerProps {
  position: FlowPosition;
  view: FlowsView;
  onPosition: (next: FlowPosition) => void;
}

function FlowPager({ position, view, onPosition }: Readonly<FlowPagerProps>) {
  const t = useT();
  const pageCount = flowPageCount(view.total);
  if (pageCount <= 1) {
    return null;
  }
  return (
    <Row justify="flex-end" mt={14}>
      <Pagination.Root
        page={position.page}
        pageCount={pageCount}
        onPageChange={(next) => onPosition(flowPositionAt(next, position, view.flows))}
        label={t('network.tabConnections')}
      />
    </Row>
  );
}

export function NetworkConnections() {
  const callerName = useCallerName();
  const [filters, setFilters] = useState<FlowFilters>(NO_FLOW_FILTERS);
  const [live, setLive] = useState(true);
  const [position, setPosition] = useState<FlowPosition>(FIRST_FLOW_PAGE);
  const journal = useJournal({ filters, position, live });
  const { rules, declared } = useFlowRules();
  const view = journal.data ?? NO_FLOWS;
  const { flows } = view;

  return (
    <>
      <FlowFiltersBar
        filters={filters}
        onFiltersChange={(next) => {
          setFilters(next);
          setPosition(FIRST_FLOW_PAGE);
        }}
        callers={callerChoices(declared, flows, filters.caller)}
        purposes={purposeChoices(declared, flows, filters.caller, filters.purpose)}
        callerName={callerName}
        live={live}
        onLiveChange={setLive}
      />
      {journal.isError ? <NetworkLoadFailed error={journal.error} /> : null}
      {journal.isPending ? <TableSkeleton rows={8} /> : null}
      {journal.data && flows.length === 0 ? <FlowsEmpty filtered={isFiltered(filters)} /> : null}
      <FlowJournal flows={flows} rules={rules} />
      <FlowPager position={position} view={view} onPosition={setPosition} />
    </>
  );
}
