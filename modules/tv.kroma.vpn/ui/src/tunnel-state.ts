import type { ModuleTranslate } from '@kromatv/module-sdk';
import type { VpnAdminView } from './schemas';

type TunnelState = 'off' | 'up' | 'down';

export function tunnelState({ wgConfigured, status }: VpnAdminView): TunnelState {
  if (!wgConfigured) {
    return 'off';
  }
  return status?.connected ? 'up' : 'down';
}

/** What carries the tunnel, in one line: the provider and the server it
 *  reaches, or the local port of a config no provider is known for. */
export function tunnelMode(
  { wgConfigured, provider, localPort }: VpnAdminView,
  t: ModuleTranslate,
): string {
  if (!wgConfigured) {
    return t('vpn.modeOff');
  }
  if (!provider) {
    return t('vpn.modeWireguard', { port: String(localPort) });
  }
  if (provider.kind === 'mullvad') {
    const place = [provider.countryName, provider.cityName].filter(Boolean).join(', ');
    return t('vpn.modeMullvad', { place, server: provider.hostname });
  }
  return provider.server
    ? t('vpn.modeProton', { server: provider.server })
    : t('vpn.modeProtonUnnamed');
}
