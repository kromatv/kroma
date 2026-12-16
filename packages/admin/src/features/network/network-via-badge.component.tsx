import type { InboundVia } from '@kromatv/client/network';
import { type BadgeFace, FaceBadge } from '#admin/shared/network/network-face-badge.component';

const FACE: Record<InboundVia, BadgeFace> = {
  lan: { tone: 'neutral', labelKey: 'network.viaLan' },
  vpn: { tone: 'info', labelKey: 'network.viaVpn' },
  tunnel: { tone: 'info', labelKey: 'network.viaTunnel' },
  internet: { tone: 'warning', labelKey: 'network.viaInternet' },
};

export function ViaBadge({ via }: Readonly<{ via: InboundVia }>) {
  return <FaceBadge faces={FACE} value={via} />;
}
