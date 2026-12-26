import type { QuestionnaireShortcuts } from './questionnaire-context';

const KEYS: Readonly<Record<QuestionnaireShortcuts, string>> = {
  numbers: '123456789',
  letters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
};

/** The key a choice answers to, by its place among the item's choices. */
function shortcutOf(mode: QuestionnaireShortcuts | undefined, at: number): string | undefined {
  return mode && KEYS[mode][at];
}

/** Where among the item's choices a key points, or -1. */
function placeOf(mode: QuestionnaireShortcuts, key: string): number {
  return key.length === 1 ? KEYS[mode].indexOf(key.toUpperCase()) : -1;
}

export { placeOf, shortcutOf };
