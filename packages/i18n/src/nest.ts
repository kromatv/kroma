import type { Catalog } from './types';

const REF = /\$t\(\s*([\w.-]+)\s*\)/g;
const ANY_REF = /\$t\(\s*[\w.-]+\s*\)/;

function quotes(template: string): boolean {
  return template.includes('$t(');
}

/** Whether a template still names a key, i.e. {@link expandRefs} could not
 *  resolve it. A catalog that ships one of these has a typo or a cycle. */
export function hasUnresolvedRef(template: string): boolean {
  return ANY_REF.test(template);
}

interface Walk {
  readonly chain: readonly Catalog[];
  readonly done: Map<string, string>;
  readonly visiting: Set<string>;
}

function expand(key: string, template: string, walk: Walk): string {
  walk.visiting.add(key);
  const expanded = template.replace(REF, (whole, ref: string) => resolveRef(ref, walk) ?? whole);
  walk.visiting.delete(key);
  walk.done.set(key, expanded);
  return expanded;
}

function resolveRef(key: string, walk: Walk): string | undefined {
  const cached = walk.done.get(key);
  if (cached !== undefined || walk.visiting.has(key)) {
    return cached;
  }
  const template = walk.chain.find((catalog) => catalog[key] !== undefined)?.[key];
  return template === undefined ? undefined : expand(key, template, walk);
}

function defined(catalog: Catalog | undefined): catalog is Catalog {
  return catalog !== undefined;
}

function expandCatalog(catalog: Catalog, chain: readonly Catalog[]): Catalog {
  const walk: Walk = { chain, done: new Map(), visiting: new Set() };
  const expanded: Record<string, string> = {};
  for (const [key, template] of Object.entries(catalog)) {
    expanded[key] = quotes(template)
      ? (walk.done.get(key) ?? expand(key, template, walk))
      : template;
  }
  return expanded;
}

/** Expand `$t(other.key)` references inside catalog values, once, so a term
 *  written in one place reads the same everywhere it is quoted.
 *
 *  A reference resolves against its own locale first, then the default locale,
 *  then the same two in `against`: the catalogs already built, for a part that
 *  arrives later. One that names a missing key, or that closes a cycle, is left
 *  standing as `$t(...)` rather than throwing: a catalog is data, and a bad
 *  entry must not take the app down at import. Guard the shipped catalogs with
 *  {@link hasUnresolvedRef} in a test instead.
 *
 *  Runs at construction, never per translation, which is what lets
 *  interpolation stay a single pass. */
export function expandRefs<C extends Record<string, Record<string, string>>>(
  catalogs: C,
  defaultLocale: keyof C & string,
  against?: Readonly<Record<string, Catalog | undefined>>,
): C {
  const fallback: Catalog = catalogs[defaultLocale] ?? {};
  const out: Record<string, Catalog> = {};

  for (const [locale, catalog] of Object.entries(catalogs)) {
    // Most catalogs quote nothing, and this runs at import over every key: a television feels the
    // copy.
    if (!Object.values(catalog).some(quotes)) {
      out[locale] = catalog;
      continue;
    }
    const chain = [catalog, fallback, against?.[locale], against?.[defaultLocale]].filter(defined);
    out[locale] = expandCatalog(catalog, chain);
  }

  return out as unknown as C;
}
