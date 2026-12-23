import { type Lang, shapeProblem } from './notes-draft';

/** A drafted note as it is written, or null, with a warning, when its headings are not usable. */
export function usable(note: string | undefined, lang: Lang): string | null {
  if (!note) {
    return null;
  }
  const problem = shapeProblem(note, lang);
  if (problem) {
    console.warn(`::warning::drafted ${lang}.md rejected: ${problem}`);
    return null;
  }
  return `${note.trimEnd()}\n`;
}

const list = (items: readonly string[]) =>
  items.length ? items.map((item) => `- ${item}`) : ['- none'];

/** What the writer says a reviewer should know, in Markdown. */
export function reviewNote(drafted: { leftOut: string[]; blockers: string[] } | null): string {
  if (!drafted) {
    return 'Drafted from the commit subjects: no model answered.\n';
  }
  return [
    '### Left out',
    '',
    ...list(drafted.leftOut),
    '',
    '### Checks a pull request asked for that nothing shows were done',
    '',
    ...list(drafted.blockers),
    '',
  ].join('\n');
}
