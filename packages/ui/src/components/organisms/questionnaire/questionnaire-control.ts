import { defineControl, typed } from '#ui/lib/control';

/** One item's answer: the value of the choice picked or the text written, or
 *  the values picked on an item that takes several. */
type QuestionnaireAnswer = string | readonly string[];

/** Every answer, keyed by the item's `name`. */
type QuestionnaireAnswers = Readonly<Record<string, QuestionnaireAnswer>>;

/** Where an item stands: picked or written, passed over on purpose, or neither. */
type QuestionnaireItemStatus = 'answered' | 'skipped' | 'unanswered';

const NO_ANSWERS: QuestionnaireAnswers = {};

const NONE: readonly string[] = [];

function listOf(answer: QuestionnaireAnswer | undefined): readonly string[] {
  if (answer === undefined) {
    return NONE;
  }
  return typeof answer === 'string' ? [answer] : answer;
}

function answered(answer: QuestionnaireAnswer | undefined): boolean {
  return listOf(answer).some((value) => value.trim() !== '');
}

function picked(answer: QuestionnaireAnswer | undefined, value: string): boolean {
  return listOf(answer).includes(value);
}

function settled(answers: QuestionnaireAnswers): string {
  const kept = Object.keys(answers)
    .filter((name) => answered(answers[name]))
    .sort((a, b) => a.localeCompare(b))
    .map((name) => [name, answers[name]]);
  return JSON.stringify(kept);
}

const sameAnswers = (a: QuestionnaireAnswers, b: QuestionnaireAnswers) => settled(a) === settled(b);

const unskip = (skipped: readonly string[], name: string) =>
  skipped.includes(name) ? { skipped: skipped.filter((each) => each !== name) } : {};

function flipped(answer: QuestionnaireAnswer | undefined, value: string): readonly string[] {
  const list = listOf(answer);
  return list.includes(value) ? list.filter((each) => each !== value) : [...list, value];
}

function without(answers: QuestionnaireAnswers, name: string): QuestionnaireAnswers {
  return Object.fromEntries(Object.entries(answers).filter(([key]) => key !== name));
}

/** The answers of a `<Questionnaire.Root>`, and the items passed over on
 *  purpose. */
const questionnaireControl = defineControl('questionnaire', {
  state: {
    value: typed<QuestionnaireAnswers>(NO_ANSWERS),
    skipped: typed<readonly string[]>(NONE),
  },
  actions: {
    answer: ({ value, skipped }, name: string, next: QuestionnaireAnswer) => ({
      value: { ...value, [name]: next },
      ...unskip(skipped, name),
    }),
    toggle: ({ value, skipped }, name: string, choice: string) => ({
      value: { ...value, [name]: flipped(value[name], choice) },
      ...unskip(skipped, name),
    }),
    skip: ({ value, skipped }, name: string) => ({
      value: without(value, name),
      skipped: skipped.includes(name) ? skipped : [...skipped, name],
    }),
    reset: (_now, to: QuestionnaireAnswers) => ({ value: to, skipped: NONE }),
  },
});

export type { QuestionnaireAnswer, QuestionnaireAnswers, QuestionnaireItemStatus };
export { answered, NO_ANSWERS, picked, questionnaireControl, sameAnswers };
