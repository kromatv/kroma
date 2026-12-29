import { quotedIn } from './interpolate';
import { namespaceOf } from './layout';
import type { Catalog } from './types';

/** Catalogs that are in the bundle, by locale and then by namespace, each read only when it is
 *  needed. */
export type DeferredCatalogs = Readonly<Record<string, Readonly<Record<string, () => Catalog>>>>;

/** What of the {@link DeferredCatalogs} nobody read yet. */
export class UnreadCatalogs {
  private readonly asked = new Map<string, Set<string>>();
  private readonly waiting: Map<string, Map<string, () => Catalog>>;

  /** `codesOf` names the locales a message is looked up in when a locale renders. */
  constructor(
    deferred: DeferredCatalogs,
    private readonly codesOf: (locale: string) => readonly string[],
  ) {
    this.waiting = new Map(
      Object.entries(deferred).map(([locale, namespaces]) => [
        locale,
        new Map(Object.entries(namespaces)),
      ]),
    );
  }

  /** Reads what a lookup of `key` in `locale` needs: the key's namespace, and every namespace its
   *  messages quote. Null when all of it was read before. */
  take(locale: string, key: string): Record<string, Catalog> | null {
    if (this.waiting.size === 0) {
      return null;
    }
    const namespace = namespaceOf(key);
    return this.isFirst(locale, namespace) ? this.read(this.codesOf(locale), namespace) : null;
  }

  private isFirst(locale: string, namespace: string): boolean {
    const asked = this.asked.get(locale) ?? new Set();
    this.asked.set(locale, asked);
    if (asked.has(namespace)) {
      return false;
    }
    asked.add(namespace);
    return true;
  }

  private read(codes: readonly string[], namespace: string): Record<string, Catalog> {
    const read: Record<string, Record<string, string>> = {};
    const wanted = new Set([namespace]);
    for (const name of wanted) {
      for (const code of codes) {
        const catalog = this.once(code, name);
        if (catalog) {
          read[code] = Object.assign(read[code] ?? {}, catalog);
          quotedNamespaces(catalog).forEach((quoted) => wanted.add(quoted));
        }
      }
    }
    return read;
  }

  private once(locale: string, namespace: string): Catalog | undefined {
    const namespaces = this.waiting.get(locale);
    const read = namespaces?.get(namespace);
    namespaces?.delete(namespace);
    return read?.();
  }
}

function quotedNamespaces(catalog: Catalog): string[] {
  return Object.values(catalog)
    .filter((template) => template.includes('$t('))
    .flatMap(quotedIn)
    .map(namespaceOf);
}
