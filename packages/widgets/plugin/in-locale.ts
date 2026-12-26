/** A widget's text in `locale`, else in English, else in the first language it has. */
export function inLocale(texts: Record<string, string>, locale: string): string {
  return texts[locale] ?? texts.en ?? Object.values(texts).slice(0, 1).join('');
}
