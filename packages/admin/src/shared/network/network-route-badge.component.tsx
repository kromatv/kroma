import type { FlowRoute } from '@kromatv/client/network';
import { type BadgeFace, FaceBadge } from '#admin/shared/network/network-face-badge.component';

const FACE: Record<FlowRoute, BadgeFace> = {
  direct: { tone: 'neutral', labelKey: 'network.routeDirect' },
  vpn: { tone: 'info', labelKey: 'network.routeVpn' },
  blocked: { tone: 'danger', labelKey: 'network.routeBlocked' },
};

export function RouteBadge({ route }: Readonly<{ route: FlowRoute }>) {
  return <FaceBadge faces={FACE} value={route} />;
}
