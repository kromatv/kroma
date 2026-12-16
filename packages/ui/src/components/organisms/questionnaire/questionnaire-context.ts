import type { ControlSize } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';
import type {
  QuestionnaireAnswer,
  QuestionnaireAnswers,
  QuestionnaireItemStatus,
} from './questionnaire-control';

/** Which key each choice of the item showing answers to. */
type QuestionnaireShortcuts = 'letters' | 'numbers';

/** What `<Questionnaire.Root>` hands `onSubmit` beside the answers. */
interface QuestionnaireSubmitDetails {
  /** The items passed over with `<Questionnaire.Skip>`, in the order they were. */
  skipped: readonly string[];
}

interface QuestionnaireMember {
  name: string;
  required: boolean;
  disabled: boolean;
}

interface QuestionnaireMoves {
  previous: () => void;
  next: () => void;
  skip: () => void;
  submit: () => void;
  reset: () => void;
}

interface QuestionnaireState extends QuestionnaireMoves {
  item: string;
  position: number;
  count: number;
  canGoPrevious: boolean;
  canGoNext: boolean;
  optional: boolean;
  resettable: boolean;
  answers: QuestionnaireAnswers;
  size: ControlSize;
  shortcuts: QuestionnaireShortcuts | undefined;
  landing: number;
  answer: (name: string, next: QuestionnaireAnswer) => void;
  toggle: (name: string, choice: string) => void;
  flagged: (name: string) => boolean;
  statusOf: (name: string) => QuestionnaireItemStatus;
  engaged: () => boolean;
  place: (member: QuestionnaireMember) => void;
  drop: (name: string) => void;
}

interface QuestionnaireItemState {
  name: string;
  multiple: boolean;
  invalid: boolean;
  label: string | undefined;
}

interface QuestionnaireChoicesState {
  values: readonly string[];
  target: string | undefined;
  keyOf: (value: string) => string | undefined;
}

const [QuestionnaireContext, useQuestionnairePart] =
  partContext<QuestionnaireState>('Questionnaire.Root');

const [ItemContext, useItemPart] = partContext<QuestionnaireItemState>('Questionnaire.Item');

const [ChoicesContext, useChoicesPart] =
  partContext<QuestionnaireChoicesState>('Questionnaire.Choices');

export type {
  QuestionnaireChoicesState,
  QuestionnaireItemState,
  QuestionnaireMember,
  QuestionnaireMoves,
  QuestionnaireShortcuts,
  QuestionnaireState,
  QuestionnaireSubmitDetails,
};
export {
  ChoicesContext,
  ItemContext,
  QuestionnaireContext,
  useChoicesPart,
  useItemPart,
  useQuestionnairePart,
};
