import { resolveInChain, translateChain } from './chain';
import { activeKeyInspector, overridesRevision } from './dev-overrides';
import type { CatalogStore } from './store';
import type { PluralRule, TVars } from './types';

type Bound = (key: string, vars?: TVars) => string;

interface Bindings<L extends string> {
  store: CatalogStore<L>;
  plural: PluralRule | undefined;
  /** Told of a key no catalog answers, which renders as itself. */
  missed: (locale: L, key: string) => void;
}

export interface BoundTranslators<L extends string> {
  /** Moves when a catalog lands, a scope comes or goes, or a dev switch moves. */
  readonly version: () => number;
  readonly translator: (locale: L, scope?: string) => Bound;
}

/** One translator per locale and scope, until the version moves. Each reads the
 *  chain on every call rather than capturing it, so an added catalog still
 *  reaches it. Identity matters: a React hook hands this straight to callers who
 *  put it in a `useMemo` dependency list, and a fresh closure per render would
 *  quietly defeat all of them. */
export function boundTranslators<L extends string>(bindings: Bindings<L>): BoundTranslators<L> {
  const { store } = bindings;
  const bound = new Map<string, Bound>();
  const version = () => store.version() + overridesRevision();
  let revision = version();

  return {
    version,
    translator(locale, scope) {
      const current = version();
      if (current !== revision) {
        bound.clear();
        revision = current;
      }
      const cacheKey = scope === undefined ? locale : `${locale} ${scope}`;
      const held = bound.get(cacheKey);
      if (held) {
        return held;
      }
      const fresh = bind(bindings, locale, scope);
      bound.set(cacheKey, fresh);
      return fresh;
    },
  };
}

function bind<L extends string>(bindings: Bindings<L>, locale: L, scope?: string): Bound {
  const { store, plural } = bindings;
  const missed = (key: string): string => {
    bindings.missed(locale, key);
    return key;
  };
  const inspector = activeKeyInspector();
  if (!inspector) {
    return (key, vars) =>
      translateChain(store.chain(locale, scope), key, vars, plural) ?? missed(key);
  }
  return (key, vars) => {
    const { from, text } = resolveInChain(store.chain(locale, scope), key, vars, plural);
    return inspector({ key, from, locale, text: text ?? missed(key), vars });
  };
}
