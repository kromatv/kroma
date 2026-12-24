import type { SpkArch } from '#site/lib/arch';
import { type Entry, entryVersion } from '#site/lib/catalog-entry';
import { dsmVersion } from '#site/lib/dsm-version';

export type Release = {
  channel: 'stable' | 'canary';
  arch: SpkArch;
  version: string;
  day: string;
  size: string;
  spk: string;
  release: string;
  notes: string;
  md5: string | null;
};

export const mb = (bytes: number) => `${(bytes / 1048576).toFixed(1)} MB`;

export function toRelease(e: Entry): Release {
  return {
    channel: e.channel,
    arch: e.arch,
    version: dsmVersion(entryVersion(e)),
    day: e.publishedAt ? e.publishedAt.slice(0, 10) : '',
    size: mb(e.info?.size ?? e.spkSize),
    spk: e.spkUrl,
    release: e.releaseUrl,
    notes: e.notes,
    md5: e.info?.md5 ?? null,
  };
}

/** The newest version a channel offers, one row per arch it was built for. */
export function newestOf(rows: readonly Release[], channel: Release['channel']): Release[] {
  const first = rows.find((r) => r.channel === channel);
  return rows.filter((r) => r.channel === channel && r.version === first?.version);
}
