import type { StoreModule } from '@kromatv/client/modules';
import { type Dependencies, depEntries } from '@kromatv/module-sdk';
import type { AdminModule } from '#admin/shared/module-api/module-api';
import type { PointRef } from '#admin/features/modules/module-points';

/** A module as the server holds it, as the catalog offers it, or both. */
export interface KnownModule {
  id: string;
  installed: AdminModule | undefined;
  entry: StoreModule | undefined;
}

/** What a module has to do with the others, each list sorted by id and none
 *  naming a module twice. */
export interface Relations {
  /** The modules it does not run without. */
  requires: readonly KnownModule[];
  /** The ones it can use: those it names, and those that answer it. */
  worksWith: readonly KnownModule[];
  /** The installed modules that count on it. */
  usedBy: readonly KnownModule[];
  /** The modules of the catalog made to add to it. */
  addons: readonly KnownModule[];
}

type Declared = AdminModule | StoreModule;

const saidBy = ({ installed, entry }: KnownModule): Declared | undefined => installed ?? entry;

const idsOf = (deps: Dependencies | null | undefined) => depEntries(deps).map(({ id }) => id);

function answers(module: KnownModule, need: PointRef): boolean {
  const answered: readonly PointRef[] = saidBy(module)?.contributes ?? [];
  return answered.some((c) => c.point === need.point && (!need.id || c.id === need.id));
}

const needsOf = (module: KnownModule): readonly PointRef[] => saidBy(module)?.consumes ?? [];

const requiredBy = (module: KnownModule) => idsOf(saidBy(module)?.dependencies);

function countsOn(other: KnownModule, module: KnownModule): boolean {
  return (
    requiredBy(other).includes(module.id) ||
    idsOf(saidBy(other)?.optionalDependencies).includes(module.id) ||
    needsOf(other).some((need) => answers(module, need))
  );
}

function addsTo(other: KnownModule, module: KnownModule): boolean {
  const answered: readonly PointRef[] = saidBy(other)?.contributes ?? [];
  return (
    requiredBy(other).includes(module.id) ||
    answered.some(({ point }) => point.startsWith(`${module.id}/`))
  );
}

/** Every module the server or its catalog knows, once each, by id. */
export function knownModules(
  installed: readonly AdminModule[],
  offered: readonly StoreModule[],
): Map<string, KnownModule> {
  const ids = [...new Set<string>([...installed, ...offered].map((m) => m.id))].sort((a, b) =>
    a.localeCompare(b),
  );
  return new Map(
    ids.map((id) => [
      id,
      {
        id,
        installed: installed.find((m) => m.id === id),
        entry: offered.find((m) => m.id === id),
      },
    ]),
  );
}

/** What `module` has to do with the others `known`. A module is in the first
 *  list that takes it, in the order `Relations` names them. */
export function relationsOf(
  module: KnownModule,
  known: ReadonlyMap<string, KnownModule>,
): Relations {
  const others = [...known.values()].filter(({ id }) => id !== module.id);
  const placed = new Set<string>();
  const take = (modules: readonly KnownModule[]) => {
    const fresh = modules.filter(({ id }) => !placed.has(id));
    fresh.forEach(({ id }) => placed.add(id));
    return fresh;
  };
  const named = (ids: readonly string[]) =>
    ids.map((id) => known.get(id) ?? { id, installed: undefined, entry: undefined });
  const optional = idsOf(saidBy(module)?.optionalDependencies);
  const answering = others.filter((o) => needsOf(module).some((need) => answers(o, need)));
  return {
    requires: take(named(requiredBy(module))),
    worksWith: take([...named(optional.filter((id) => known.has(id))), ...answering]),
    usedBy: take(others.filter((o) => o.installed && countsOn(o, module))),
    addons: take(others.filter((o) => addsTo(o, module))),
  };
}
