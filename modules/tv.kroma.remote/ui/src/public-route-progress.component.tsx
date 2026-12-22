import type { PublicRoute } from '@kromatv/client/network';
import { useAdminHost, useFormat, usePoll, useT } from '@kromatv/module-sdk';
import { Note, ProgressLine } from './progress-line.component';

const POLL_MS = 4000;

const TONE = {
  closed: 'warning',
  asking: 'warning',
  open: 'success',
  refused: 'danger',
} as const satisfies Record<PublicRoute['state'], unknown>;

export function PublicRouteProgress({ address }: Readonly<{ address?: string | null }>) {
  const { client } = useAdminHost();
  const { data } = usePoll(
    ['admin', 'network', 'public-route'],
    () => client.network.publicRoute(),
    POLL_MS,
  );
  const words = useWords(data ?? { state: 'asking' });
  return (
    <ProgressLine tone={TONE[data?.state ?? 'asking']} label={words.label} address={address}>
      {words.notes.map((note) => (
        <Note key={note}>{note}</Note>
      ))}
    </ProgressLine>
  );
}

function useWords(route: PublicRoute): { label: string; notes: string[] } {
  const t = useT();
  const format = useFormat();
  switch (route.state) {
    case 'open':
      return { label: t('admin.remoteDirectReady'), notes: [t('admin.remoteDirectReadyHint')] };
    case 'refused': {
      const when = format.stamp(route.retryMs) ?? '';
      return {
        label: t('admin.remoteDirectNoCertificate'),
        notes: [t('admin.remoteDirectNoCertificateHint', { when }), route.why],
      };
    }
    default:
      return { label: t('admin.remoteDirectAsking'), notes: [t('admin.remoteDirectAskingHint')] };
  }
}
