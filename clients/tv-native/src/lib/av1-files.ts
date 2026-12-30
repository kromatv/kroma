import { type NativeModule, requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

declare class LgSetNativeModule extends NativeModule {
  getPanelSize(): { width: number; height: number };
}

interface MakerListing {
  since?: number;
  ultraHdOnly: boolean;
}

const LISTINGS: Readonly<Record<string, MakerListing>> = {
  tizen: { since: 6, ultraHdOnly: false },
  webos: { since: 5, ultraHdOnly: true },
  linux: { ultraHdOnly: false },
  windows: { ultraHdOnly: false },
  macos: { ultraHdOnly: false },
};

const ULTRA_HD_WIDTH = 3840;

function hasUltraHdPanel(): boolean {
  const panel = requireOptionalNativeModule<LgSetNativeModule>('ExpoWebOS')?.getPanelSize();
  return panel !== undefined && panel.width >= ULTRA_HD_WIDTH;
}

/**
 * Whether this set's own player opens AV1 files, by what its maker lists: every
 * Samsung set from Tizen 6.0, the Ultra HD LG sets from webOS 5.0
 * (`docs/reference/av1-decoding.md`), and a Linux or Windows
 * computer, whose player brings its own decoder. No other platform is listed here.
 */
export function playsAv1Files(): boolean {
  const listing = LISTINGS[Platform.OS];
  if (listing === undefined) {
    return false;
  }
  const { since, ultraHdOnly } = listing;
  const listed = since === undefined || Number(Platform.Version) >= since;
  return listed && (!ultraHdOnly || hasUltraHdPanel());
}
