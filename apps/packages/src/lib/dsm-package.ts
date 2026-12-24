import { type Entry, entryVersion, type SpkInfo } from '#site/lib/catalog-entry';
import { dsmVersion } from '#site/lib/dsm-version';

const maintainedAt = (home: string) => ({
  maintainer: 'KROMA',
  maintainer_url: home,
  distributor: 'KROMA',
  distributor_url: home,
});

// No `beta` field: DSM's package-center list silently HIDES a `beta:true`
// package served from a dynamic source. The channel is gated server-side by
// WHICH entry we serve (see `FEEDS`), not by a per-package flag.
const QUIET_INSTALL = {
  qinst: true,
  qstart: true,
  qupgrade: true,
  deppkgs: null,
  conflictpkgs: null,
  startable: 'yes',
};

/** One catalog entry -> the JSON object DSM's Package Center expects (same shape
 * as SynoCommunity's spkrepo). Must not emit `model`/`type`/`price`: DSM reads
 * `model: []` as an EMPTY supported-model whitelist and hides the row on every
 * NAS. */
export function toDsmPackage(e: Entry, origin: string, repo: string) {
  const info: Partial<SpkInfo> = e.info ?? {};
  const icon = `${origin}/icon.png`;
  return {
    package: info.package ?? 'kroma',
    version: dsmVersion(entryVersion(e)),
    dname: info.dname ?? 'KROMA',
    desc: info.desc ?? 'KROMA - self-hosted, direct-play HEVC media streaming.',
    download_count: 0,
    recent_download_count: 0,
    link: e.spkUrl,
    size: info.size ?? e.spkSize,
    md5: info.md5,
    thumbnail: [icon],
    thumbnail_retina: [icon],
    snapshot: [],
    ...maintainedAt(`https://github.com/${repo}`),
    changelog: e.releaseUrl,
    firmware: info.firmware ?? '7.0-40000',
    ...QUIET_INSTALL,
  };
}
