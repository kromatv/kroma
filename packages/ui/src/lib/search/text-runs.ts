import type { TextMatch } from './text-match';

/** One stretch of a text, and whether the query found it. */
interface TextRun {
  text: string;
  hit: boolean;
  at: number;
}

/** `text` cut into what a match found and what lies between, for drawing the match. */
function textRuns(text: string, match: TextMatch | null): TextRun[] {
  const chars = Array.from(text);
  const runs: TextRun[] = [];
  let at = 0;
  for (const [from, to] of match?.ranges ?? []) {
    if (from > at) {
      runs.push({ text: chars.slice(at, from).join(''), hit: false, at });
    }
    runs.push({ text: chars.slice(from, to).join(''), hit: true, at: from });
    at = to;
  }
  if (at < chars.length) {
    runs.push({ text: chars.slice(at).join(''), hit: false, at });
  }
  return runs;
}

export type { TextRun };
export { textRuns };
