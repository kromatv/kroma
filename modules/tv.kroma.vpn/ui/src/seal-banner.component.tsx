import { useFormat, useT } from '@kromatv/module-sdk';
import { Callout } from '@kromatv/ui/kit';
import type { VpnBandwidthView } from './schemas';
import { bypassedBytes, type SealNote, sealNote } from './seal-note';

const LOOK = {
  noBridge: { tone: 'accent', icon: 'shield-x' },
  leaked: { tone: 'danger', icon: 'shield-x' },
  gap: { tone: 'accent', icon: 'shield-x' },
  sealed: { tone: 'success', icon: 'shield-check' },
} as const satisfies Record<SealNote['kind'], object>;

export function SealBanner({ view }: Readonly<{ view: VpnBandwidthView }>) {
  const t = useT();
  const fmt = useFormat();
  const note = sealNote(view);
  const bypassed = bypassedBytes(view);
  return (
    <Callout.Root size="sm" {...LOOK[note.kind]}>
      <Callout.Title>{text(t, fmt, note)}</Callout.Title>
      {bypassed > 0 ? (
        <Callout.Detail>
          {t('vpnBandwidth.bypassed', { total: fmt.bytes(bypassed) })}
        </Callout.Detail>
      ) : null}
    </Callout.Root>
  );
}

function text(
  t: ReturnType<typeof useT>,
  fmt: ReturnType<typeof useFormat>,
  note: SealNote,
): string {
  switch (note.kind) {
    case 'noBridge':
      return t('vpnBandwidth.noBridge');
    case 'leaked':
      return t('vpnBandwidth.leaked', { total: fmt.bytes(note.bytes) });
    case 'gap':
      return t('vpnBandwidth.gap', { duration: fmt.uptime(note.secs) });
    default:
      return t('vpnBandwidth.sealed');
  }
}
