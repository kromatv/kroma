/** Message catalogs by locale, each a flat map of message keys to text. */
export type Catalogs = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** A message in every language a catalog has it in, for a widget's name and
 * description in the system gallery. Throws when none has it, so a mistyped
 * key fails the build. */
export function inEveryLanguage(catalogs: Catalogs, key: string): Record<string, string> {
  const found = Object.entries(catalogs).flatMap(([locale, catalog]) => {
    const text = catalog[key];
    return text ? [[locale, text] as const] : [];
  });
  if (!found.length) {
    throw new Error(`no catalog has the gallery text ${key}`);
  }
  return Object.fromEntries(found);
}
