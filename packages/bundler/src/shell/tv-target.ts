import type { GateTier } from '../legacy/engine-gate.ts';

export interface TvTarget {
  platform: 'tizen' | 'webos' | 'bench' | 'web';
  port: number;
  chromeFloor?: number;
  legacyChrome?: number;
  /** Floor of a second legacy tier, for engines below the custom-properties
   * line (M49). Tizen 3.0 is M47. Requires `legacyChrome`; built after it, and
   * it is this tier's build that writes the engine gate into index.html. */
  deepLegacyChrome?: number;
  deviceDev?: boolean;
}

/** Which legacy bundle a config builds. `deep` needs `deepLegacyChrome`. */
export type LegacyTier = 'legacy' | 'deep';

export interface LegacyBuild {
  dir: LegacyTier;
  entry: string;
  chrome: number;
  /** The tiers index.html chooses from, on the one built last alone. */
  gate: GateTier[] | undefined;
}

// Custom properties are the M49 line, which is exactly what splits a 2017 Tizen
// 3.0 set (M47) from every set the ordinary legacy tier was built for.
const SUPPORTS_CUSTOM_PROPERTIES =
  "window.CSS && window.CSS.supports && window.CSS.supports('color', 'var(--k)')";

function floorOf(target: TvTarget, tier: LegacyTier): number {
  const chrome = tier === 'deep' ? target.deepLegacyChrome : target.legacyChrome;
  if (!chrome) {
    throw new Error(`tv.target for ${target.platform} has no ${tier} chrome floor`);
  }
  return chrome;
}

/** The tiers below the modern one, newest engine first: each but the last needs
 *  a probe for what separates it from the next, and the last is the fallback. */
function gateOf({ deepLegacyChrome }: TvTarget): GateTier[] {
  return deepLegacyChrome
    ? [{ dir: 'legacy', probe: SUPPORTS_CUSTOM_PROPERTIES }, { dir: 'deep' }]
    : [{ dir: 'legacy' }];
}

/** What one legacy tier of `target` is built from, and for. */
export function legacyBuild(target: TvTarget, tier: LegacyTier): LegacyBuild {
  const chrome = floorOf(target, tier);
  const tiers = gateOf(target);
  return {
    dir: tier,
    entry: `src/main.${tier}.ts`,
    chrome,
    gate: tiers.at(-1)?.dir === tier ? tiers : undefined,
  };
}
