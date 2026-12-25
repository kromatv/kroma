// Handed in by a workbench at startup and never shipped with the kit (see
// @kromatv/ui/vite/icon-catalog).

/** One glyph's place in Tabler's own catalogue. */
interface IconEntry {
  category: string;
  tags: readonly string[];
}

/** Tabler's entries, keyed by Tabler's own glyph name. */
type IconCatalog = Readonly<Record<string, IconEntry>>;

const FILLED = 'filled';

// The kit's slug and Tabler's name put their separators in different places (`ab`, `a-b`). No two
// names collide without them.
function flatten(name: string): string {
  return name.replaceAll('-', '');
}

/** Immutable metadata lookup owned by the library that loaded it. */
function createIconCatalog(catalog: IconCatalog) {
  const index = new Map(Object.entries(catalog).map(([name, entry]) => [flatten(name), entry]));
  const categories = Object.freeze(
    [...new Set(Object.values(catalog).map((entry) => entry.category))].sort((a, b) =>
      a.localeCompare(b),
    ),
  );
  /** A `-filled` glyph takes its base glyph's entry, as the catalogue lists only outlines. */
  function iconEntry(name: string): IconEntry | null {
    const flat = flatten(name);
    const hit = index.get(flat);
    if (hit) {
      return hit;
    }
    if (!flat.endsWith(FILLED)) {
      return null;
    }
    return index.get(flat.slice(0, -FILLED.length)) ?? null;
  }

  function iconCategories(): readonly string[] {
    return categories;
  }

  return Object.freeze({ iconEntry, iconCategories });
}
const EMPTY_ICON_CATALOG = createIconCatalog({});
type IconCatalogIndex = ReturnType<typeof createIconCatalog>;

export type { IconCatalog, IconCatalogIndex, IconEntry };
export { createIconCatalog, EMPTY_ICON_CATALOG };
