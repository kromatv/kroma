import { workSummary } from '#site/lib/completion';
import type { Language, LocaleSummary, StateCounts } from '#site/lib/views';

/** The line under a language: its own name, its tag, and what is left to do in it: `français · fr · 3 missing`. */
export function languageHint({ nativeName, tag }: Language, states: StateCounts): string {
  return `${nativeName} · ${tag} · ${workSummary(states) ?? 'All translated'}`;
}

/** The same line in a project's list, where the source says what it is instead: nobody translates it. */
export function listedHint({ language, states, isSource }: LocaleSummary): string {
  return isSource
    ? `${language.nativeName} · ${language.tag} · The text every language translates`
    : languageHint(language, states);
}
