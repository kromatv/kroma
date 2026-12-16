import type {
  DeclaredAccess,
  ModulePermissions,
  StoreCatalog,
  StoreModule,
} from '@kromatv/client/modules';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import {
  type ChangeRow,
  updateChanges,
} from '#admin/shared/module-permissions/module-update-changes';
import type {
  Access,
  ModuleAccess,
  PermissionSource,
} from '#admin/shared/module-permissions/module-permissions';
import {
  declaredSource,
  declaresAccess,
} from '#admin/shared/module-permissions/module-permissions-declared';

type List<T> = readonly T[] | null | undefined;
type Net = NonNullable<ModulePermissions['net']>;
type Files = NonNullable<ModulePermissions['fs']>;

interface Reach<T> {
  read?: readonly T[] | null;
  write?: readonly T[] | null;
}

const NO_NET: Net = {};
const NO_FILES: Files = {};
const NO_ACCESS: Access = {};

const union = <T>(lists: readonly List<T>[]): T[] => [
  ...new Set(lists.flatMap((list) => list ?? [])),
];

const added = <T>(next: List<T>, before: List<T>): T[] =>
  (next ?? []).filter((item) => !(before ?? []).includes(item));

function addedEntries<T>(next: List<T>, before: List<T>): T[] {
  const seen = new Set((before ?? []).map((entry) => JSON.stringify(entry)));
  return (next ?? []).filter((entry) => !seen.has(JSON.stringify(entry)));
}

const accessOf = (
  sources: readonly PermissionSource[],
  pick: (s: PermissionSource) => Access | null | undefined,
) => ({
  read: union(sources.map((source) => pick(source)?.read)),
  write: union(sources.map((source) => pick(source)?.write)),
});

/** What an installed module declares, or null when it names no permission,
 *  core table or setting. */
export function installedSource(
  module: Pick<AdminModule, 'permissions' | 'storage' | 'settings' | 'helpers' | 'origin'>,
): PermissionSource | null {
  if (!declaresAccess(module)) {
    return null;
  }
  return {
    permissions: module.permissions ?? {},
    storage: module.storage,
    settings: module.settings,
    helpers: module.helpers ?? {},
    official: module.origin?.official ?? false,
  };
}

/** Whether a catalog row comes from the official registry: the row names the
 *  registry it came from, and the catalog says which registry is official. */
export function fromOfficialRegistry(catalog: StoreCatalog, entry: StoreModule): boolean {
  return (
    entry.official ||
    catalog.registries.some((registry) => registry.official && registry.name === entry.source)
  );
}

function mergedNet(declared: readonly ModulePermissions[]): Net {
  const nets = declared.map((one) => one.net ?? NO_NET);
  return {
    connect: nets.flatMap((net) => net.connect ?? []),
    listen: nets.flatMap((net) => net.listen ?? []),
    discovery: union(nets.map((net) => net.discovery)),
    host: nets.some((net) => net.host),
  };
}

/** Everything several modules declare, as if one module declared it all. */
export function mergeSources(sources: readonly PermissionSource[]): PermissionSource {
  const declared = sources.map((source) => source.permissions);
  const files = declared.map((one) => one.fs ?? NO_FILES);
  return {
    permissions: {
      net: mergedNet(declared),
      fs: { read: union(files.map((fs) => fs.read)), write: union(files.map((fs) => fs.write)) },
      run: union(declared.map((one) => one.run)),
      env: union(declared.map((one) => one.env)),
    },
    storage: { core: accessOf(sources, (source) => source.storage?.core) },
    settings: accessOf(sources, (source) => source.settings),
  };
}

function addedReach<T>(next: Reach<T>, before: Reach<T>) {
  return { read: added(next.read, before.read), write: added(next.write, before.write) };
}

function addedNet(now: Net, was: Net): Net {
  return {
    connect: addedEntries(now.connect, was.connect),
    listen: addedEntries(now.listen, was.listen),
    discovery: added(now.discovery, was.discovery),
    host: Boolean(now.host && !was.host),
  };
}

function addedPermissions(now: ModulePermissions, was: ModulePermissions): ModulePermissions {
  return {
    net: addedNet(now.net ?? NO_NET, was.net ?? NO_NET),
    fs: addedReach(now.fs ?? NO_FILES, was.fs ?? NO_FILES),
    run: added(now.run, was.run),
    env: added(now.env, was.env),
  };
}

const coreOf = (source: PermissionSource): Access => source.storage?.core ?? NO_ACCESS;

/** What `next` declares that `before` did not: what an update asks for on top
 *  of the version installed. */
export function addedAccess(next: PermissionSource, before: PermissionSource): PermissionSource {
  return {
    permissions: addedPermissions(next.permissions, before.permissions),
    storage: { core: addedReach(coreOf(next), coreOf(before)) },
    settings: addedReach(next.settings ?? NO_ACCESS, before.settings ?? NO_ACCESS),
    helpers: next.helpers,
    official: next.official,
  };
}

type ConsentRow = DeclaredAccess & ChangeRow & { official?: boolean };

/** The modules an install asks the operator to accept, the one asked for
 *  first. `sheet` is everything each declares; `entries` is what each brings,
 *  which for a module already installed is only what this version adds.
 *  `changes` is what an update changes besides access. `updating` says the
 *  module asked for is one of those. */
export function consentOf(
  rows: readonly ConsentRow[],
  requested: string,
  installed: readonly AdminModule[],
) {
  const ordered = [
    ...rows.filter((row) => row.id === requested),
    ...rows.filter((row) => row.id !== requested),
  ];
  const sheet: ModuleAccess[] = ordered.map(({ id, name, ...row }) => ({
    id,
    name,
    source: declaredSource(row),
  }));
  const entries = sheet.map((module, at): ModuleAccess => {
    const current = ordered[at]?.installedVersion
      ? installed.find((one) => one.id === module.id)
      : undefined;
    const before = current ? installedSource(current) : null;
    if (!before || !module.source) {
      return module;
    }
    return { ...module, source: addedAccess(module.source, before) };
  });
  return {
    sheet,
    entries,
    changes: updateChanges(ordered, installed),
    updating: Boolean(rows.find((row) => row.id === requested)?.installedVersion),
    unofficial: rows.filter((row) => !row.official).length,
  };
}
