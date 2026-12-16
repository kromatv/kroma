/** What `language` is called in `inLocale`, capitalised as a heading, or null where Intl does
 *  not know it. */
export function languageName(language: string, inLocale: string): string | null {
  try {
    const name = new Intl.DisplayNames([inLocale], { type: 'language' }).of(language);
    if (!name || name === language) {
      return null;
    }
    return name.charAt(0).toLocaleUpperCase(inLocale) + name.slice(1);
  } catch {
    return null;
  }
}
