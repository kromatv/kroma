import { echoT } from '@kromatv/module-sdk/testing';
import type {
  MullvadLocations,
  SavedConfig,
  VpnAdminView,
  VpnBandwidthSeries,
  VpnBandwidthTotals,
  VpnBandwidthView,
  VpnProvider,
} from './schemas';

export const MULLVAD: Extract<VpnProvider, { kind: 'mullvad' }> = {
  kind: 'mullvad',
  country: 'se',
  countryName: 'Sweden',
  city: 'got',
  cityName: 'Gothenburg',
  hostname: 'se-got-wg-001',
  deviceName: 'happy otter',
};

export const PROTON: VpnProvider = { kind: 'proton', server: 'CH#3', portForwarding: true };

export const PLACES: MullvadLocations = {
  countries: [
    {
      code: 'se',
      name: 'Sweden',
      owned: true,
      cities: [
        { code: 'got', name: 'Gothenburg', owned: true },
        { code: 'mma', name: 'Malmo', owned: false },
      ],
    },
    {
      code: 'jp',
      name: 'Japan',
      owned: false,
      cities: [{ code: 'tyo', name: 'Tokyo', owned: false }],
    },
  ],
};

/** A kept config named `id`, on no tunnel unless `over` says otherwise. */
export function saved(id: string, over: Partial<SavedConfig> = {}): SavedConfig {
  return { id, label: id, provider: null, active: false, routable: false, ...over };
}

/** The status of a server with a tunnel up and no known provider. */
export function vpnView(over: Partial<VpnAdminView> = {}): VpnAdminView {
  return {
    provider: null,
    saved: [],
    routerSlots: 4,
    wgConfigured: true,
    bridgeRunning: true,
    localPort: 25345,
    status: null,
    ...over,
  };
}

const NO_SERIES: VpnBandwidthSeries = {
  sealedDown: [],
  sealedUp: [],
  unsealedDown: [],
  unsealedUp: [],
  bypassDown: [],
  bypassUp: [],
  unsealedSecs: [],
};

const NO_TOTALS: VpnBandwidthTotals = {
  sealedDownBytes: 0,
  sealedUpBytes: 0,
  unsealedDownBytes: 0,
  unsealedUpBytes: 0,
  bypassDownBytes: 0,
  bypassUpBytes: 0,
  sealedSecs: 0,
  unsealedSecs: 0,
};

/** A day of traffic in which nothing moved, but for what `series` and `totals` say. */
export function bandwidthView({
  series,
  totals,
  ...over
}: Partial<Omit<VpnBandwidthView, 'series' | 'totals'>> & {
  series?: Partial<VpnBandwidthSeries>;
  totals?: Partial<VpnBandwidthTotals>;
} = {}): VpnBandwidthView {
  return {
    range: '24h',
    startedAt: 1_000,
    stepSecs: 600,
    bridgeConfigured: true,
    ...over,
    series: { ...NO_SERIES, ...series },
    totals: { ...NO_TOTALS, ...totals },
  };
}

/** How the page writes `size` kilobytes. */
export const kilobytes = (size: number) => echoT('format.size.kilobytes', { size: String(size) });
