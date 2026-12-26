import type { StoreModule, StoreOptionalModule, StorePlan } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';

/** Names the modules of an install in the reader's language. The server names
 *  them in English, `for` included, so a name is looked up by what it says. */
export interface PlanWords {
  nameOf: (id: string, name: string) => string;
  plan: (plan: StorePlan) => StorePlan;
  optional: (optional: readonly StoreOptionalModule[]) => StoreOptionalModule[];
}

/** How an install's modules are named in `locale`, by the `catalog` they come
 *  from. One the catalog does not hold keeps the name the server gave it. */
export function planWords(catalog: readonly StoreModule[], locale: string): PlanWords {
  const byId = new Map<string, string>(catalog.map((m) => [m.id, moduleWords(m, locale).name]));
  const byName = new Map(catalog.map((m) => [m.name, moduleWords(m, locale).name]));
  const nameOf = (id: string, name: string) => byId.get(id) ?? name;
  const asker = (name: string) => byName.get(name) ?? name;
  const optional = (offered: readonly StoreOptionalModule[]) =>
    offered.map((m) => ({ ...m, name: nameOf(m.id, m.name), for: m.for && asker(m.for) }));
  return {
    nameOf,
    optional,
    plan: (plan) => ({
      ...plan,
      modules: plan.modules.map((m) => ({ ...m, name: nameOf(m.id, m.name) })),
      optional: optional(plan.optional),
      missing: plan.missing.map((m) => ({ ...m, for: asker(m.for) })),
    }),
  };
}
