export type SpkArch = 'x86_64' | 'aarch64';

/** Every package arch, in the order a page lists them. */
export const SPK_ARCHES: readonly SpkArch[] = ['x86_64', 'aarch64'];

const X86_64_ARCHES = new Set([
  'x86_64',
  'x64',
  'noarch',
  'apollolake',
  'avoton',
  'braswell',
  'broadwell',
  'broadwellnk',
  'broadwellnkv2',
  'broadwellntbap',
  'bromolow',
  'cedarview',
  'denverton',
  'geminilake',
  'grantley',
  'icelaked',
  'kvmx64',
  'purley',
  'v1000',
  'r1000',
  'epyc7002',
]);

const AARCH64_ARCHES = new Set([
  'aarch64',
  'armv8',
  'rtd1296',
  'rtd1619',
  'rtd1619b',
  'armada37xx',
]);

/** The arch a package file is built for: `kroma-0.1.39.3636657-aarch64.spk`
 *  is `aarch64`, and any other name the x86_64 package, which is all a
 *  release carried before the ARM one. */
export function spkArch(name: string): SpkArch {
  return name.endsWith('-aarch64.spk') ? 'aarch64' : 'x86_64';
}

/** The package a NAS installs, from the `arch` DSM reports (its platform, such
 *  as `apollolake` or `rtd1296`), or null when none is built for it. A request
 *  that reports no arch gets the x86_64 package. */
export function packageArch(arch: string | null): SpkArch | null {
  if (!arch) {
    return 'x86_64';
  }
  const platform = arch.toLowerCase();
  if (X86_64_ARCHES.has(platform)) {
    return 'x86_64';
  }
  return AARCH64_ARCHES.has(platform) ? 'aarch64' : null;
}
