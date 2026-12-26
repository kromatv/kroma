// Not `\p{M}`: the legacy webOS engine cannot parse unicode property escapes.

const REMEMBERED = 4096;
const SLUGS = new Map<string, string>();

/** The URL segment a display name folds to: lowercased, accents dropped, every
 * run of anything else turned into one `-`, with no leading or trailing one.
 * Idempotent: a slug read back off a URL folds to itself. */
export function slugify(raw: string): string {
  let slug = SLUGS.get(raw);
  if (slug === undefined) {
    slug = fold(raw);
    if (SLUGS.size >= REMEMBERED) {
      SLUGS.clear();
    }
    SLUGS.set(raw, slug);
  }
  return slug;
}

function fold(raw: string): string {
  const dashed = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-');
  // Sliced: at most one dash is left at each end, and an anchored pattern would scan a string of
  // dashes from every position.
  return dashed.slice(dashed.startsWith('-') ? 1 : 0, dashed.endsWith('-') ? -1 : undefined);
}
