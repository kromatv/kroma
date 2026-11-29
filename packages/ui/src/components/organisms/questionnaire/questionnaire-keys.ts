import type { QuestionnaireShortcuts } from './questionnaire-context';

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

const DIGIT = /^[1-9]$/;

/** The key a choice answers to, by its place among the item's choices. */
function shortcutOf(mode: QuestionnaireShortcuts | undefined, at: number): string | undefined {
  if (mode === 'numbers') {
    return at < 9 ? String(at + 1) : undefined;
  }
  return mode === 'letters' ? LETTERS[at]?.toUpperCase() : undefined;
}

/** Where among the item's choices a key points, or -1. */
function placeOf(mode: QuestionnaireShortcuts, key: string): number {
  if (mode === 'numbers') {
    return DIGIT.test(key) ? Number(key) - 1 : -1;
  }
  return key.length === 1 ? LETTERS.indexOf(key.toLowerCase()) : -1;
}

export { placeOf, shortcutOf };
