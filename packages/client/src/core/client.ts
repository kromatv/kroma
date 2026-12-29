import type { RequestContext } from './http';

// Exported again so a domain imports this one module: `declare module` resolves only against a
// module already in the program.
export type { Query, RequestContext } from './http';

/**
 * Every namespace `KromaClient` carries.
 *
 * Nothing enumerates them. A domain declares itself into this interface from
 * its own `src/api/<name>/client.ts`, and the runtime finds the same folder by
 * globbing, so adding a domain is adding a folder.
 */
// oxlint-disable-next-line typescript/no-empty-interface -- every domain augments it from its own file.
export interface Domains {}

/** A domain's endpoints over the shared transport. Each `client.ts` default-exports one. */
export type DomainFactory = (ctx: RequestContext) => object;

/** The folder name out of a globbed path: `./media/client.ts` is `media`. */
export function domainKey(path: string): string {
  return path.split('/').at(-2) ?? '';
}

/** An object whose entries are worked out when they are first read. A television builds the
 * endpoints and schemas of the few domains it uses, not of all of them at start. */
export function lazily<T>(reads: Readonly<Record<string, () => T>>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [name, read] of Object.entries(reads)) {
    Object.defineProperty(out, name, {
      configurable: true,
      enumerable: true,
      get() {
        const value = read();
        Object.defineProperty(out, name, { value });
        return value;
      },
    });
  }
  return out;
}

/** Hand one context to every discovered domain, each when it is first used. */
export function bindDomains(
  ctx: RequestContext,
  factories: Readonly<Record<string, DomainFactory>>,
): Domains {
  const bound = Object.keys(factories).map((name) => [name, () => factories[name]?.(ctx)] as const);
  return lazily(Object.fromEntries(bound)) as unknown as Domains;
}
