interface Words {
  name?: string | null;
  description?: string | null;
  tagline?: string | null;
  news?: Readonly<Record<string, string>> | null;
}

interface Worded extends Words {
  name: string;
  translations?: Readonly<Record<string, Words>> | null;
}

/** What a module says about itself, in one language. */
export interface ModuleWording {
  name: string;
  description: string;
  tagline: string | null;
}

/** One thing that changed in a module, on its `date` (`2026-12-26`). */
export interface ModuleNote {
  date: string;
  text: string;
}

function spokenIn(module: Pick<Worded, 'translations'>, locale: string): Words {
  const own = module.translations ?? {};
  const language = locale.split('-')[0] ?? locale;
  return own[locale] ?? own[language] ?? {};
}

/** A module's own words in `locale`: the language asked for, else the language
 *  it belongs to (`fr` for `fr-CH`), else the English the manifest is written
 *  in, word by word. */
export function moduleWords(module: Worded, locale: string): ModuleWording {
  const spoken = spokenIn(module, locale);
  return {
    name: spoken.name ?? module.name,
    description: spoken.description ?? module.description ?? '',
    tagline: spoken.tagline ?? module.tagline ?? null,
  };
}

/** What changed in a module, in `locale` as {@link moduleWords} reads it, the
 *  newest first. */
export function moduleNews(
  module: Pick<Worded, 'news' | 'translations'>,
  locale: string,
): ModuleNote[] {
  const spoken = spokenIn(module, locale).news;
  const notes = Object.entries(module.news ?? {});
  return notes
    .map(([date, text]) => ({ date, text: spoken?.[date] ?? text }))
    .sort((one, other) => (one.date < other.date ? 1 : -1));
}
