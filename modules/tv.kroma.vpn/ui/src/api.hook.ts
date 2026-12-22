import { moduleApiHook } from '@kromatv/module-sdk';
import { type SaveVpnBody, SaveVpnResult } from './api.gen';
import {
  type MullvadConnectBody,
  MullvadConnectResult,
  MullvadLocations,
  type MullvadPlaceBody,
  type SavedConfig,
  SavedConfigs,
  VpnAdminView,
  type VpnBandwidthRange,
  VpnBandwidthView,
} from './schemas';

export const useVpnApi = moduleApiHook((api) => ({
  status: () => api.get('/vpn', VpnAdminView),
  /** Store the WireGuard config (write-only; "" removes it) and restart the
   *  bridge + embedded engine. */
  save: (body: SaveVpnBody) => api.put('/vpn', body, SaveVpnResult),
  /** Every country and city Mullvad can take the tunnel to. */
  mullvadLocations: () => api.get('/vpn/mullvad/locations', MullvadLocations),
  /** Connect through Mullvad, registering this server on the account the first
   *  time. A refusal is a 4xx whose body is a `MullvadRefusal`. */
  mullvadConnect: (body: MullvadConnectBody) =>
    api.post('/vpn/mullvad', body, MullvadConnectResult),
  /** Keep another place on this server's Mullvad device as a tunnel of its own
   *  that a network rule can name. Costs no device on the account. */
  mullvadAddToRouter: (body: MullvadPlaceBody) =>
    api.post('/vpn/mullvad/router', body, SavedConfigs),
  /** Remove this server from the Mullvad account and stop the tunnel. */
  mullvadDisconnect: () => api.delete('/vpn/mullvad'),
  /** Free one of the account's device slots. */
  mullvadRemoveDevice: (accountNumber: string, deviceId: string) =>
    api.post('/vpn/mullvad/devices/remove', { accountNumber, deviceId }),
  /** Keep WireGuard configs for one-click switching; the first one becomes the
   *  tunnel's at once. */
  keepConfigs: (configs: string[]) => api.post('/vpn/saved', { configs, use: true }, SavedConfigs),
  /** Switch the tunnel to a kept config. */
  switchTo: (id: string) => api.post(`/vpn/saved/${encodeURIComponent(id)}/use`, {}, SavedConfigs),
  /** Give a kept config a tunnel of its own that a network rule can pick, or
   *  take it back. A full router answers 409 `{ code: "routerFull", max }`. */
  flipRoutable: ({ id, routable }: SavedConfig) =>
    api.put(`/vpn/saved/${encodeURIComponent(id)}/network`, { on: !routable }, SavedConfigs),
  /** `null` when no download module is installed to answer. */
  bandwidth: (range: VpnBandwidthRange) =>
    api.get(`/vpn/bandwidth?range=${range}`, VpnBandwidthView.nullable()),
}));
