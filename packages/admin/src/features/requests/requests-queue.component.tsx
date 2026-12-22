import { apiErrorText } from '@kromatv/client';
import type { MediaRequest, RequestCounts, RequestStatus } from '@kromatv/client/requests';
import type { MessageKey } from '@kromatv/i18n';
import { Table, useAdminHost, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, type ColorValue, Row } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useAdminPlatform } from '#admin/shared/platform/admin-platform';
import { ConsoleFilters } from '#admin/shared/console/console-filters.component';
import { ConsoleToolbar } from '#admin/shared/console/console-toolbar.component';
import { PageActions } from '#admin/shared/console/page-actions.component';
import { NewRequestDialog } from '#admin/features/requests/request-new-dialog.component';
import { RequestRowView } from '#admin/features/requests/request-row.component';
import { Chip, ConsoleSearch, flash } from '#admin/shared/console/table-console';
import { useRequestList } from '#admin/features/requests/use-request-list.hook';
import { EmptyNote } from '#admin/shared/page/empty-note.component';
import { Polled } from '#admin/shared/page/poll-status.component';

type Bucket = 'pending' | 'active' | 'available' | 'closed' | 'all';

const FIRST_BUCKET: Bucket = 'pending';

const ACTIVE: ReadonlySet<RequestStatus> = new Set([
  'approved',
  'searching',
  'downloading',
  'importing',
  'partially_available',
]);

const IN_BUCKET: Readonly<Record<Bucket, (status: RequestStatus) => boolean>> = {
  pending: (status) => status === 'pending',
  active: (status) => ACTIVE.has(status),
  available: (status) => status === 'available',
  closed: (status) => status === 'denied' || status === 'failed',
  all: () => true,
};

interface BucketChip {
  bucket: Bucket;
  label: MessageKey;
  dot?: ColorValue;
  count: (counts: RequestCounts) => number;
}

const CHIPS: readonly BucketChip[] = [
  { bucket: 'pending', label: 'requests.filter.pending', dot: 'text/45', count: (c) => c.pending },
  { bucket: 'active', label: 'requests.filter.active', dot: 'accent', count: (c) => c.active },
  {
    bucket: 'available',
    label: 'requests.filter.available',
    dot: 'success',
    count: (c) => c.available,
  },
  {
    bucket: 'closed',
    label: 'requests.filter.closed',
    dot: 'danger',
    count: (c) => c.denied + c.failed,
  },
  { bucket: 'all', label: 'requests.filter.all', count: (c) => c.total },
];

const COLUMNS = [
  { min: 200 },
  { width: 190, from: 'md' },
  { width: 110, from: 'md' },
  { width: 132 },
  { width: 110 },
] as const;

function queueRows(all: readonly MediaRequest[], bucket: Bucket, query: string): MediaRequest[] {
  const needle = query.trim().toLowerCase();
  const said = (request: MediaRequest) =>
    !needle ||
    request.title.toLowerCase().includes(needle) ||
    (request.requestedByName ?? '').toLowerCase().includes(needle);
  return all.filter((request) => IN_BUCKET[bucket](request.status) && said(request));
}

function useReview(reload: () => Promise<void>) {
  const t = useT();
  const { client } = useAdminHost();
  const canReview = useCap('requests.manage');
  const act = (label: string, call: () => Promise<unknown>) => {
    if (!canReview) {
      return;
    }
    void call()
      .then(() => {
        flash(label);
        return reload();
      })
      .catch((error: unknown) => flash(apiErrorText(error, t('requests.actionFailed'))));
  };
  return {
    canReview,
    approve: (r: MediaRequest) =>
      act(t('requests.toastApproved', { title: r.title }), () => client.requests.approve(r.id)),
    deny: (r: MediaRequest) =>
      act(t('requests.toastDenied', { title: r.title }), () => client.requests.deny(r.id)),
  };
}

interface ChipsProps {
  counts: RequestCounts | undefined;
  bucket: Bucket;
  onBucket: (bucket: Bucket) => void;
}

function BucketChips({ counts, bucket, onBucket }: Readonly<ChipsProps>) {
  const t = useT();
  return (
    <Row wrap gap={10}>
      {CHIPS.map((chip) => (
        <Chip
          key={chip.bucket}
          label={t(chip.label)}
          count={counts ? chip.count(counts) : undefined}
          dot={chip.dot}
          on={bucket === chip.bucket}
          onClick={() => onBucket(chip.bucket)}
        />
      ))}
    </Row>
  );
}

function QueueFilters(chips: Readonly<ChipsProps>) {
  const t = useT();
  return (
    <ConsoleFilters.Root
      active={Number(chips.bucket !== FIRST_BUCKET)}
      onReset={() => chips.onBucket(FIRST_BUCKET)}
      stacked
    >
      <ConsoleFilters.Item label={t('requests.colStatus')}>
        <BucketChips {...chips} />
      </ConsoleFilters.Item>
    </ConsoleFilters.Root>
  );
}

interface ToolbarProps extends ChipsProps {
  query: string;
  onQuery: (query: string) => void;
  onAdd: (() => void) | null;
}

function QueueToolbar({ query, onQuery, onAdd, ...chips }: Readonly<ToolbarProps>) {
  const t = useT();
  return (
    <Box mb={16}>
      <ConsoleToolbar
        search={
          <ConsoleSearch
            value={query}
            onChange={onQuery}
            placeholder={t('requests.searchPlaceholder')}
          />
        }
        filters={<QueueFilters {...chips} />}
        actions={
          onAdd ? (
            <PageActions
              primary={{ label: t('requests.newRequest'), icon: 'plus', onPress: onAdd }}
            />
          ) : null
        }
      />
    </Box>
  );
}

interface TableProps {
  none: boolean;
  rows: readonly MediaRequest[];
  review: ReturnType<typeof useReview>;
  onOpen: (id: string) => void;
}

function QueueTable({ none, rows, review, onOpen }: Readonly<TableProps>) {
  const t = useT();
  return (
    <Table.Root columns={COLUMNS}>
      <Table.Header>
        <Table.Column>{t('requests.colTitle')}</Table.Column>
        <Table.Column>{t('requests.colRequester')}</Table.Column>
        <Table.Column>{t('requests.colDate')}</Table.Column>
        <Table.Column>{t('requests.colStatus')}</Table.Column>
        <Table.Cell />
      </Table.Header>
      {rows.map((r) => (
        <RequestRowView
          key={r.id}
          req={r}
          canReview={review.canReview}
          onOpen={() => onOpen(r.id)}
          onApprove={() => review.approve(r)}
          onDeny={() => review.deny(r)}
        />
      ))}
      {rows.length === 0 ? (
        <EmptyNote icon="inbox" title={none ? 'requests.empty' : 'requests.noMatch'} />
      ) : null}
    </Table.Root>
  );
}

function useQueue() {
  const { open } = useAdminPlatform();
  const { reload, ...poll } = useRequestList();
  const review = useReview(reload);
  const [bucket, setBucket] = useState<Bucket>(FIRST_BUCKET);
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const rows = queueRows(poll.data?.requests ?? [], bucket, query);
  const openRequest = (id: string) => open({ to: '/admin/requests/$id', params: { id } });
  const toolbar = {
    query,
    onQuery: setQuery,
    onAdd: review.canReview ? () => setAdding(true) : null,
    counts: poll.data?.counts,
    bucket,
    onBucket: setBucket,
  };
  return { poll, reload, review, toolbar, rows, openRequest, adding, setAdding };
}

/** The moderation queue, as the Requests tab of the library page. */
export function RequestsQueue() {
  const { poll, reload, review, toolbar, rows, openRequest, adding, setAdding } = useQueue();
  return (
    <>
      <QueueToolbar {...toolbar} />
      <Polled poll={poll}>
        {(data) => (
          <QueueTable
            none={data.requests.length === 0}
            rows={rows}
            review={review}
            onOpen={openRequest}
          />
        )}
      </Polled>
      <NewRequestDialog
        open={adding}
        onClose={() => setAdding(false)}
        onCreated={() => void reload()}
        onOpenRequest={(id) => {
          setAdding(false);
          void reload();
          openRequest(id);
        }}
      />
    </>
  );
}
