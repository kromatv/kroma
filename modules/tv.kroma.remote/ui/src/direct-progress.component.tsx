import { useT } from '@kromatv/module-sdk';
import type { DirectState, DirectStatus } from './api.gen';
import { Note, ProgressLine } from './progress-line.component';
import { PublicRouteProgress } from './public-route-progress.component';

const SHOWN = {
  off: { tone: 'neutral', label: 'admin.remoteDisconnected', hint: null },
  httpsOff: {
    tone: 'warning',
    label: 'admin.remoteDirectHttpsOff',
    hint: 'admin.remoteDirectHttpsOffHint',
  },
  searching: {
    tone: 'warning',
    label: 'admin.remoteDirectSearching',
    hint: 'admin.remoteDirectSearchingHint',
  },
  noRouter: {
    tone: 'danger',
    label: 'admin.remoteDirectNoRouter',
    hint: 'admin.remoteDirectNoRouterHint',
  },
  open: {
    tone: 'warning',
    label: 'admin.remoteDirectOpen',
    hint: 'admin.remoteDirectOpenHint',
  },
  taken: { tone: 'danger', label: 'admin.remoteDirectTaken', hint: 'admin.remoteDirectTakenHint' },
  refused: {
    tone: 'danger',
    label: 'admin.remoteDirectRefused',
    hint: 'admin.remoteDirectNoRouterHint',
  },
  unreachable: { tone: 'danger', label: 'admin.remoteDirectUnreachable', hint: null },
} as const satisfies Record<DirectState, unknown>;

export function DirectProgress({ status }: Readonly<{ status: DirectStatus }>) {
  const t = useT();
  if (status.state === 'off') {
    return null;
  }
  if (status.certifiable) {
    return <PublicRouteProgress address={status.address} />;
  }
  const { tone, label } = SHOWN[status.state];
  return (
    <ProgressLine tone={tone} label={t(label)} address={status.address}>
      <DirectNotes status={status} />
    </ProgressLine>
  );
}

function DirectNotes({ status }: Readonly<{ status: DirectStatus }>) {
  const t = useT();
  if (status.behindAnotherRouter) {
    return <Note alarming>{t('admin.remoteDirectBehind')}</Note>;
  }
  const addressUnknown = status.state === 'open' && !status.address;
  const hint = addressUnknown ? null : SHOWN[status.state].hint;
  return (
    <>
      {hint ? <Note>{t(hint)}</Note> : null}
      {status.detail ? <Note>{status.detail}</Note> : null}
    </>
  );
}
