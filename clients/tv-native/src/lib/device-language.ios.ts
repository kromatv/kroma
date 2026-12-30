/** The language of the Apple TV's menus as a BCP 47 tag. */
export function deviceLanguage(): string | null {
  return new Intl.DateTimeFormat().resolvedOptions().locale;
}
