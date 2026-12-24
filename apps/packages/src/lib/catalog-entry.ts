import { SPK_ARCHES, type SpkArch } from '#site/lib/arch';
import { cmpDsmVersion, dsmVersion, versionFromSpkName } from '#site/lib/dsm-version';

export type SpkInfo = {
  package: string;
  version: string;
  dname: string;
  desc: string;
  arch: string;
  firmware: string;
  size: number;
  md5: string;
  beta: boolean;
};

export type Entry = {
  channel: 'stable' | 'canary';
  arch: SpkArch;
  tag: string;
  releaseName: string;
  releaseUrl: string;
  publishedAt: string;
  spkName: string;
  spkUrl: string;
  spkSize: number;
  notes: string;
  info: SpkInfo | null;
};

export function entryVersion(e: Entry): string {
  return e.info?.version ?? versionFromSpkName(e.spkName);
}

/** DSM's ordering of what two entries install: positive when `a` is ahead. */
export function cmpEntryVersion(a: Entry, b: Entry): number {
  return cmpDsmVersion(dsmVersion(entryVersion(a)), dsmVersion(entryVersion(b)));
}

/** Newest version first, its packages in `SPK_ARCHES` order, then the newest
 *  upload. */
export function cmpEntries(a: Entry, b: Entry): number {
  const byArch = SPK_ARCHES.indexOf(a.arch) - SPK_ARCHES.indexOf(b.arch);
  return -cmpEntryVersion(a, b) || byArch || b.publishedAt.localeCompare(a.publishedAt);
}
