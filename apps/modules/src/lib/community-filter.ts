import {
  compareRaw,
  hexFromSri,
  type ModuleRecord,
  type RegistryArtifact,
  type RegistryEntry,
  type RegistryVersion,
  signedMessage,
  verifySignature,
} from '@kromatv/registry';
import { type CommunityEntry, prefixCovers } from '#site/lib/community';
import { safeIcon } from '#site/lib/community-icon';

/** What one listed registry may serve: the ids under its prefix that the
 *  official catalog does not serve, and when it pins a key, only what that key signed. */
export type CommunityRule = Pick<CommunityEntry, 'prefix' | 'publicKey'> & {
  official: ReadonlySet<string>;
};

interface Release {
  id: string;
  version: string;
  publicKey: string | undefined;
}

function isServed(artifact: RegistryArtifact, release: Release): Promise<boolean> {
  if (!artifact.url.startsWith('https://')) {
    return Promise.resolve(false);
  }
  if (release.publicKey === undefined) {
    return Promise.resolve(true);
  }
  const { signature } = artifact;
  if (signature?.publicKey !== release.publicKey) {
    return Promise.resolve(false);
  }
  const digest = hexFromSri(artifact.integrity);
  return verifySignature(signature, signedMessage(release.id, release.version, digest));
}

async function servedArtifacts(artifacts: readonly RegistryArtifact[], release: Release) {
  const served = await Promise.all(artifacts.map((artifact) => isServed(artifact, release)));
  return artifacts.filter((_, i) => served[i]);
}

const admits = (rule: CommunityRule, id: string) =>
  prefixCovers(rule.prefix, id) && !rule.official.has(id);

/** An index entry as the community registry serves it, or `null` when the rule
 *  leaves it no artifact. */
export async function servedEntry(
  entry: RegistryEntry,
  rule: CommunityRule,
): Promise<RegistryEntry | null> {
  if (!admits(rule, entry.id)) {
    return null;
  }
  const release = { id: entry.id, version: entry.version, publicKey: rule.publicKey };
  const artifacts = await servedArtifacts(entry.artifacts, release);
  return artifacts.length > 0 ? { ...entry, icon: safeIcon(entry.icon), artifacts } : null;
}

async function servedVersions(
  record: ModuleRecord,
  publicKey: string | undefined,
): Promise<Record<string, RegistryVersion>> {
  const filtered = await Promise.all(
    Object.entries(record.versions).map(async ([version, release]) => {
      const artifacts = await servedArtifacts(release.artifacts, {
        id: record.id,
        version,
        publicKey,
      });
      return [version, { ...release, artifacts }] as const;
    }),
  );
  return Object.fromEntries(filtered.filter(([, release]) => release.artifacts.length > 0));
}

/** A module record as the community registry serves it, or `null` when the rule
 *  leaves it no version. A `latest` it dropped moves to the newest version kept. */
export async function servedRecord(
  record: ModuleRecord,
  rule: CommunityRule,
): Promise<ModuleRecord | null> {
  if (!admits(rule, record.id)) {
    return null;
  }
  const versions = await servedVersions(record, rule.publicKey);
  const newest = Object.keys(versions).sort(compareRaw).at(-1);
  if (newest === undefined) {
    return null;
  }
  const kept = (version: string) => Object.hasOwn(versions, version);
  const distTags = Object.fromEntries(
    Object.entries(record.distTags).filter(([, version]) => kept(version)),
  );
  const latest = kept(record.latest) ? record.latest : newest;
  return { ...record, icon: safeIcon(record.icon), latest, distTags, versions };
}
