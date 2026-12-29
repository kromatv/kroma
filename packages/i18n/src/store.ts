import type { Chain, ChainLink } from './chain';
import { type DeferredCatalogs, UnreadCatalogs } from './deferred';
import { expandRefs } from './nest';
import { forgetStems } from './plural';
import type { Catalog, Catalogs } from './types';

/** `$schema` points an editor at the catalog schema; it is not a message. */
export const SCHEMA_KEY = '$schema' as const;

function lookupKey(locale: string, scope: string | undefined): string {
  return scope === undefined ? locale : `${locale}\0${scope}`;
}

function withoutSchema(catalogs: Record<string, Catalog | undefined>): Record<string, Catalog> {
  const out: Record<string, Catalog> = {};
  for (const [locale, catalog] of Object.entries(catalogs)) {
    if (!catalog) {
      continue;
    }
    if (catalog[SCHEMA_KEY] === undefined) {
      out[locale] = catalog;
      continue;
    }
    const { [SCHEMA_KEY]: _pointer, ...rest } = catalog;
    out[locale] = rest;
  }
  return out;
}

/** The catalogs an instance can currently reach: the ones it was built with,
 *  plus whatever has been added since.
 *
 *  Added catalogs are scoped and layered rather than merged, because a module
 *  loaded at runtime cannot be trusted not to reuse a key the app already
 *  spells differently. A scope's own messages win for that scope and are
 *  invisible everywhere else. */
export class CatalogStore<L extends string> {
  private readonly base: Record<string, Record<string, string>> = {};
  private readonly scopes = new Map<string, Record<string, Catalog>>();
  private readonly chains = new Map<string, Chain>();
  private readonly listeners = new Set<() => void>();
  private readonly unread: UnreadCatalogs;
  private revision = 0;

  constructor(
    catalogs: Catalogs<L>,
    readonly defaultLocale: L,
    private readonly chainOf: (locale: string) => readonly string[] = (locale) =>
      locale === defaultLocale ? [locale] : [locale, defaultLocale],
    deferred: DeferredCatalogs = {},
  ) {
    this.unread = new UnreadCatalogs(deferred, (locale) => [...chainOf(locale), defaultLocale]);
    const expanded = expandRefs(withoutSchema(catalogs as Record<string, Catalog>), defaultLocale);
    // Copies, so a namespace that lands later never writes into the caller's objects.
    for (const [locale, catalog] of Object.entries(expanded)) {
      this.base[locale] = { ...catalog };
    }
  }

  /** The catalogs a lookup of `key` walks, most specific first.
   *
   *  Cached, because this is asked once per rendered string: the answer only
   *  changes when a scope is added or removed, and building a fresh array per
   *  translation is a measurable share of the cheapest path. */
  chain(key: string, locale: string, scope?: string): Chain {
    const read = this.unread.take(locale, key);
    if (read) {
      this.extend(read);
    }
    const at = lookupKey(locale, scope);
    return this.chains.get(at) ?? this.build(at, locale, scope);
  }

  private build(key: string, locale: string, scope: string | undefined) {
    const codes = this.chainOf(locale);
    const chain: ChainLink[] = [];
    const add = (from: string | null, source: Record<string, Catalog> | undefined) => {
      for (const code of codes) {
        const catalog = source?.[code];
        if (!catalog) {
          continue;
        }
        chain.push({ catalog, scope: from, locale: code });
      }
    };
    if (scope) {
      add(scope, this.scopes.get(scope));
    }
    add(null, this.base);
    this.chains.set(key, chain);
    return chain;
  }

  /** Add a scope's catalogs, returning a disposer that removes them again.
   *  Adding the same scope twice replaces it, so a module that reloads does not
   *  leave its previous messages behind. */
  add(scope: string, catalogs: Catalogs<string>): () => void {
    const own = expandRefs(withoutSchema(catalogs as Record<string, Catalog>), this.defaultLocale);
    this.scopes.set(scope, own);
    this.changed();
    return () => {
      if (this.scopes.get(scope) !== own) {
        return;
      }
      this.scopes.delete(scope);
      this.changed();
    };
  }

  /** Merge catalogs into the base ones, as a namespace loaded on demand does:
   *  visible to every translator, scoped or not, and never removed. Quiet on
   *  purpose: the caller says when a view should re-read, so a locale whose
   *  namespaces land one by one is announced once. */
  extend(catalogs: Catalogs<string>): void {
    const part = expandRefs(
      withoutSchema(catalogs as Record<string, Catalog>),
      this.defaultLocale,
      this.base,
    );
    for (const [locale, catalog] of Object.entries(part)) {
      const own = this.base[locale] ?? {};
      Object.assign(own, catalog);
      forgetStems(own);
      this.base[locale] = own;
    }
    this.chains.clear();
  }

  /** Bumped whenever a scope is added or removed or a locale's fetches have
   *  all landed, so a UI can hold it as a snapshot and re-render then. */
  version(): number {
    return this.revision;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  changed(): void {
    this.chains.clear();
    this.revision += 1;
    for (const listener of this.listeners) {
      listener();
    }
  }
}
