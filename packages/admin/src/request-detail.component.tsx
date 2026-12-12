import { hasPermission } from '@kromatv/client/accounts';
import type { MediaRequest, RequestId } from '@kromatv/client/requests';
import { ModuleSlot, useAdminHost, useAsyncAction, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Button, CardSkeleton, EmptyState, PageHeader, Row, Surface } from '@kromatv/ui/kit';
import { useState } from 'react';
import { AdminLink, useAdminPlatform } from '#admin/admin-platform';
import {
  DenyForm,
  DetailSkeleton,
  IdentityCard,
  Moderation,
  RequestColumns,
  RequesterCard,
} from '#admin/request-cards.component';
import { requestFacts } from '#admin/request-status';
import { flash } from '#admin/table-console';
import { useBackLink } from '#admin/use-back-link.hook';
import { useRequestLedger } from '#admin/use-request-ledger.hook';
import { useRequestList } from '#admin/use-request-list.hook';

const QUEUE = { to: '/admin/monitoring', search: { tab: 'requests' } } as const;

function useFlashAct(reload: () => Promise<unknown>) {
  const t = useT();
  const { busy, run } = useAsyncAction();
  const act = (label: string, call: () => Promise<unknown>): Promise<boolean> => {
    let ok = false;
    return run(async () => {
      await call();
      ok = true;
      flash(label);
      await reload();
    }).then(() => {
      if (!ok) {
        flash(t('requests.actionFailed'));
      }
      return ok;
    });
  };
  return { busy, act };
}

function useRequestDetail(id: RequestId) {
  const { user } = useAdminHost();
  const canReview = useCap('requests.manage');
  const { data, reload } = useRequestList();
  const ledger = useRequestLedger({ id, enabled: canReview });
  const { busy, act } = useFlashAct(reload);
  return {
    data,
    req: data?.requests.find((r) => r.id === id) ?? null,
    ledger: ledger.data,
    canReview,
    canModerate: canReview && user !== null && hasPermission(user, 'requests.manage'),
    busy,
    act,
  };
}

type Detail = ReturnType<typeof useRequestDetail>;

interface DetailProps {
  req: MediaRequest;
  detail: Detail;
}

function useModeration({ req, detail }: DetailProps) {
  const t = useT();
  const { client } = useAdminHost();
  const { open } = useAdminPlatform();
  const said = { title: req.title };
  return {
    approve: () => {
      void detail.act(t('requests.toastApproved', said), () => client.requests.approve(req.id));
    },
    deny: (note: string) =>
      detail.act(t('requests.toastDenied', said), () =>
        client.requests.deny(req.id, note || undefined),
      ),
    remove: () => {
      void detail
        .act(t('requests.toastDeleted', said), () => client.requests.delete(req.id))
        .then((ok) => {
          if (ok) {
            open(QUEUE);
          }
        });
    },
  };
}

type Moderate = ReturnType<typeof useModeration>;

function RequestGone() {
  const t = useT();
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.requestsTitle')}</PageHeader.Title>
      </PageHeader.Root>
      <EmptyState.Root layout="fill" icon="inbox">
        <EmptyState.Title>{t('requests.gone')}</EmptyState.Title>
        <EmptyState.Actions>
          <AdminLink {...QUEUE}>
            <Button
              variant="glass"
              size="sm"
              icon="chevron-left"
              label={t('requests.backToQueue')}
            />
          </AdminLink>
        </EmptyState.Actions>
      </EmptyState.Root>
    </>
  );
}

interface HeaderProps extends DetailProps {
  moderate: Moderate;
  onStartDeny: () => void;
}

function RequestHeader({ req, detail, moderate, onStartDeny }: Readonly<HeaderProps>) {
  const t = useT();
  const back = useBackLink({ ...QUEUE, label: t('admin.requestsTitle') });
  return (
    <PageHeader.Root>
      {back}
      <PageHeader.Title>{req.title}</PageHeader.Title>
      <PageHeader.Subtitle>{requestFacts(t, req)}</PageHeader.Subtitle>
      <PageHeader.Actions>
        <Row wrap gap={8} maxW="100%">
          {detail.canModerate ? (
            <Moderation
              req={req}
              busy={detail.busy}
              onApprove={moderate.approve}
              onStartDeny={onStartDeny}
              onDelete={moderate.remove}
            />
          ) : null}
        </Row>
      </PageHeader.Actions>
    </PageHeader.Root>
  );
}

interface DenyPanelProps {
  busy: boolean;
  moderate: Moderate;
  onClose: () => void;
}

function DenyPanel({ busy, moderate, onClose }: Readonly<DenyPanelProps>) {
  const [note, setNote] = useState('');
  const deny = (said: string) => {
    void moderate.deny(said).then((ok) => {
      if (ok) {
        onClose();
      }
    });
  };
  return (
    <Box mb={16}>
      <DenyForm busy={busy} note={note} onNote={setNote} onCancel={onClose} onDeny={deny} />
    </Box>
  );
}

function NoAcquisition() {
  const t = useT();
  return (
    <Surface elevated radius="xl" pad="none" px={28}>
      <EmptyState.Root layout="fill" icon="search">
        <EmptyState.Title>{t('requests.searchUnavailable')}</EmptyState.Title>
        <EmptyState.Hint>{t('requests.searchUnavailableHint')}</EmptyState.Hint>
      </EmptyState.Root>
    </Surface>
  );
}

function Acquisition({ req, detail }: Readonly<DetailProps>) {
  if (!detail.canReview || req.status === 'denied') {
    return <NoAcquisition />;
  }
  return (
    <ModuleSlot
      name="requests.detail"
      requestId={req.id}
      kind={req.kind}
      title={req.title}
      canGrab={detail.canModerate}
      fallback={<NoAcquisition />}
      placeholder={<CardSkeleton fields={3} />}
    />
  );
}

function RequestBody({ req, detail }: Readonly<DetailProps>) {
  const { ledger } = detail;
  return (
    <RequestColumns
      side={
        <>
          <IdentityCard
            req={req}
            overview={ledger?.overview}
            posterUrl={ledger?.posterUrl}
            localId={ledger?.localId}
          />
          <RequesterCard req={req} />
        </>
      }
      main={<Acquisition req={req} detail={detail} />}
    />
  );
}

function RequestDetail(props: Readonly<DetailProps>) {
  const moderate = useModeration(props);
  const [denying, setDenying] = useState(false);
  return (
    <>
      <RequestHeader {...props} moderate={moderate} onStartDeny={() => setDenying(true)} />
      {denying ? (
        <DenyPanel busy={props.detail.busy} moderate={moderate} onClose={() => setDenying(false)} />
      ) : null}
      <RequestBody {...props} />
    </>
  );
}

/** One media request: what was asked for and by whom, approving, denying or
 *  deleting it, and the acquisition module's search for it. A page rather than
 *  a drawer, so a search survives a reload and can be linked to. */
export function RequestDetailScreen({ id }: Readonly<{ id: RequestId }>) {
  const detail = useRequestDetail(id);
  if (detail.data && !detail.req) {
    return <RequestGone />;
  }
  if (!detail.req) {
    return <DetailSkeleton />;
  }
  return <RequestDetail req={detail.req} detail={detail} />;
}
