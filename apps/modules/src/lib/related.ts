import { dependenciesOf } from '@kromatv/registry';
import type { ListedModule } from '#site/lib/listed-module';

/** What a module has to do with the others of the catalog, none named twice. */
export interface Related {
  /** The ones it does not run without. */
  needs: readonly ListedModule[];
  /** The ones it can use, and the ones made to add to it. */
  worksWith: readonly ListedModule[];
}

const optionalOf = ({ optionalDependencies }: ListedModule) =>
  Object.keys(optionalDependencies ?? {});

const needsOf = (module: ListedModule) => Object.keys(dependenciesOf(module));

const answers = ({ contributes }: ListedModule, definer: ListedModule) =>
  (contributes ?? []).some(({ point }) => point.startsWith(`${definer.id}/`));

/** The modules of the catalog that `module` needs, and those it goes with. */
export function relatedTo(module: ListedModule, modules: readonly ListedModule[]): Related {
  const needed = new Set(needsOf(module));
  const goesWith = (other: ListedModule) =>
    optionalOf(module).includes(other.id) ||
    needsOf(other).includes(module.id) ||
    answers(module, other) ||
    answers(other, module);
  const others = modules.filter(({ id }) => id !== module.id);
  return {
    needs: others.filter(({ id }) => needed.has(id)),
    worksWith: others.filter((other) => !needed.has(other.id) && goesWith(other)),
  };
}
