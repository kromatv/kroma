import { type BeaconRecord, beaconTxt, type LanDiscoveryBridge } from './sources';

/** The one DNS-SD record this device holds on its own link. */
export interface LinkRecord {
  /** Take the current record down and put this one up. */
  replace(record: BeaconRecord): void;
  clear(): void;
}

/** Without a `publish`, or with one the platform refuses, nothing goes on the
 * link and the handoff still travels through the server. */
export function linkRecord(publish: LanDiscoveryBridge['publish']): LinkRecord {
  let unpublish: (() => void) | undefined;

  const clear = () => {
    unpublish?.();
    unpublish = undefined;
  };

  return {
    clear,
    replace(record) {
      clear();
      try {
        unpublish = publish?.({ name: record.name || 'KROMA', txt: beaconTxt(record) });
      } catch {}
    },
  };
}
