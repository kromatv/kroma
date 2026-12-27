import {
  type ModuleRecord,
  REGISTRY_API_VERSION,
  type RegistryDescriptor,
  type RegistryEntry,
  type RegistryVersion,
} from './documents/index.ts';
import { type DescribedModule, dependenciesOf, optionalDependenciesOf } from './manifest/index.ts';
import { channelOf } from './semver.ts';
import { byCodeUnit } from './sort.ts';
import { base64 } from './text.ts';

const HEX_SHA256 = /^[0-9a-f]{64}$/i;

/** A hex sha256 (what the packer records) as a Subresource-Integrity string, or
 *  `null` when the input is not one - an artifact nothing vouches for is dropped
 *  rather than described with an integrity a client cannot check. */
export function sriFromHex(hexSha256: string | null | undefined): string | null {
  if (!hexSha256 || !HEX_SHA256.test(hexSha256)) {
    return null;
  }
  const bytes = Uint8Array.from(hexSha256.matchAll(/../g), ([byte]) => Number.parseInt(byte, 16));
  return `sha256-${base64(bytes)}`;
}

const some = <T>(list: T[] | null | undefined) => (list && list.length > 0 ? list : undefined);
const someMap = <T>(map: Record<string, T> | null | undefined) =>
  map && Object.keys(map).length > 0 ? map : undefined;

// The local half of a point's name is what someone browses by, not the module that defines it.
function tagsOf(entry: DescribedModule): string[] | undefined {
  const explicit = some(entry.tags);
  if (explicit) {
    return explicit;
  }
  const points = (entry.contributes ?? []).map(({ point }) =>
    point.slice(point.lastIndexOf('/') + 1),
  );
  return some([...new Set(points)]);
}

function metaOf(entry: DescribedModule) {
  return {
    id: entry.id,
    name: entry.name,
    description: entry.description,
    tagline: entry.tagline,
    translations: entry.translations,
    news: entry.news,
    screenshots: some(entry.screenshots),
    author: entry.author,
    homepage: entry.homepage,
    repository: entry.repository,
    license: entry.license,
    category: entry.category,
    keywords: some(entry.keywords),
    tags: tagsOf(entry),
    icon: entry.icon,
  };
}

function helpersOf(entry: DescribedModule) {
  if (entry.helpers) {
    return entry.helpers;
  }
  return entry.permissions?.run?.length ? {} : undefined;
}

/** Everything a registry serves about ONE version of a module: the fields a client
 *  judges compatibility on, and the artifacts with their integrity. */
export function buildVersion(entry: DescribedModule): RegistryVersion {
  return {
    schemaVersion: entry.schemaVersion,
    engines: entry.engines,
    library: entry.library,
    dependencies: someMap(dependenciesOf(entry)),
    optionalDependencies: someMap(optionalDependenciesOf(entry)),
    definesPoints: some(entry.definesPoints),
    contributes: some(entry.contributes),
    consumes: some(entry.consumes),
    permissions: entry.permissions,
    storage: entry.storage,
    settings: entry.settings,
    helpers: helpersOf(entry),
    ui: someMap(entry.ui),
    artifacts: entry.artifacts.flatMap((a) => {
      const integrity = sriFromHex(a.sha256);
      if (!integrity) {
        return [];
      }
      return [
        {
          target: a.target,
          url: a.url,
          size: a.size,
          integrity,
          contentHash: sriFromHex(a.contentHash),
          signature: a.signature ?? undefined,
        },
      ];
    }),
  };
}

/** The versions a registry already serves for a module, folded under the one
 *  being published. */
export type KnownVersions = Partial<Pick<ModuleRecord, 'versions' | 'distTags'>>;

/** One module's full record. `known` folds this version into the versions a
 *  registry already publishes, so republishing does not drop history. */
export function buildModuleRecord(entry: DescribedModule, known?: KnownVersions): ModuleRecord {
  const versions = { ...known?.versions, [entry.version]: buildVersion(entry) };
  const channel = channelOf(entry.version);
  const distTags = { ...known?.distTags, ...(channel ? { [channel]: entry.version } : {}) };
  return {
    apiVersion: REGISTRY_API_VERSION,
    ...metaOf(entry),
    latest: distTags.latest ?? entry.version,
    distTags,
    versions,
  };
}

/** `record` with each of its versions dated by `releasedAt`, where that knows. */
export function withReleaseDates(
  record: ModuleRecord,
  releasedAt: (version: string) => string | null | undefined,
): ModuleRecord {
  const dated = Object.entries(record.versions).map(([version, described]) => {
    const at = releasedAt(version);
    return [version, at ? { ...described, releasedAt: at } : described] as const;
  });
  return { ...record, versions: Object.fromEntries(dated) };
}

/** `GET /index.json`, sorted by id so the same module set produces the same bytes. */
export function buildIndex(entries: DescribedModule[]): RegistryEntry[] {
  return entries
    .map((entry) => ({ ...metaOf(entry), version: entry.version, ...buildVersion(entry) }))
    .sort((a, b) => byCodeUnit(a.id, b.id));
}

/** `GET /registry.json`. `url` is the registry's own root, not the bundle host. */
export function buildDescriptor(
  name: string,
  url: string,
  entries: DescribedModule[],
): RegistryDescriptor {
  return {
    apiVersion: REGISTRY_API_VERSION,
    name,
    url,
    modules: entries.map((e) => e.id).sort(byCodeUnit),
  };
}

/** A descriptor that offers `setup` to a server's guided setup, in that order,
 *  less any module the registry does not serve. */
export function withSetup(
  descriptor: RegistryDescriptor,
  setup: readonly string[],
): RegistryDescriptor {
  return { ...descriptor, setup: setup.filter((id) => descriptor.modules.includes(id)) };
}
