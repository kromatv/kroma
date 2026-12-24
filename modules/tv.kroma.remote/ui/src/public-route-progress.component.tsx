import type { PublicRoute } from '@kromatv/client/network';
import { useFormat, useT } from '@kromatv/module-sdk';
import { Note, ProgressLine } from './progress-line.component';
import { usePublicRoute } from './use-public-route.hook';

const TONE = {
  closed: 'warning',
  asking: 'warning',
  open: 'success',
  refused: 'danger',
} as const satisfies Record<PublicRoute['state'], unknown>;

export function PublicRouteProgress({ address }: Readonly<{ address?: string | null }>) {
  const route = usePublicRoute() ?? { state: 'asking' };
  const words = useWords(route);
  return (
    <ProgressLine tone={TONE[route.state]} label={words.label} address={address}>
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
