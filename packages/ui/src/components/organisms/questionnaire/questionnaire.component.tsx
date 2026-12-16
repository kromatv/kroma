import type { ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import type { StepperValueDetails } from '#ui/components/molecules/stepper';
import type { ChangeDetails } from '#ui/lib/control';
import { partsOf } from '#ui/lib/parts/parts';
import {
  Actions,
  Next,
  Previous,
  Reset,
  Skip,
  Status,
  Submit,
} from './questionnaire-actions.component';
import { Choice, Choices, Hint, Input, Label } from './questionnaire-choices.component';
import {
  QuestionnaireContext,
  type QuestionnaireShortcuts,
  type QuestionnaireSubmitDetails,
  useQuestionnairePart,
} from './questionnaire-context';
import type { QuestionnaireAnswers, QuestionnaireItemStatus } from './questionnaire-control';
import { useQuestionnaireFlow } from './questionnaire-flow.hook';
import { useFrame } from './questionnaire-shortcuts.hook';
import { ErrorNote, Item, Subtitle, Title } from './questionnaire-item.component';

interface QuestionnaireRootProps {
  /** Present: you own which item shows (controlled), by its `name`. Absent:
   *  the questionnaire opens on `defaultItem`, else on its first item. */
  item?: string;
  defaultItem?: string;
  onItemChange?: (next: string, details: StepperValueDetails) => void;
  /** Present: you own the answers (controlled), keyed by each item's `name`.
   *  Absent: they start from `defaultValue`, which is also what
   *  `<Questionnaire.Reset>` puts back. */
  value?: QuestionnaireAnswers;
  defaultValue?: QuestionnaireAnswers;
  onValueChange?: (next: QuestionnaireAnswers, details: ChangeDetails) => void;
  /** Puts a key on each choice of the item showing, `A B C` or `1 2 3`, which
   *  picks it while the focus is in the questionnaire. A remote walks the same
   *  choices with the arrows and picks with OK. */
  shortcuts?: QuestionnaireShortcuts;
  /** After `<Questionnaire.Submit>` finds every required item answered. */
  onSubmit?: (answers: QuestionnaireAnswers, details: QuestionnaireSubmitDetails) => void;
  /** After `<Questionnaire.Reset>` puts the answers back. */
  onReset?: () => void;
  /** The `<Questionnaire.Item>`s and the parts around them. An item joins by
   *  rendering, at any depth and through a component of your own, in the
   *  order the items mount. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

function Root({ style, children, ...options }: Readonly<QuestionnaireRootProps>) {
  const first = partsOf(children, Item)[0]?.props.name;
  const { frame, engaged } = useFrame();
  const state = useQuestionnaireFlow({ ...options, first, engaged });
  return (
    <QuestionnaireContext value={state}>
      <Box ref={frame} gap={16} style={style}>
        {children}
      </Box>
    </QuestionnaireContext>
  );
}

/** Where the questionnaire around the caller stands. */
interface QuestionnaireReadout {
  /** The `name` of the item showing. */
  item: string;
  /** One-based, among the items that apply. */
  position: number;
  count: number;
  answers: QuestionnaireAnswers;
  statusOf: (name: string) => QuestionnaireItemStatus;
}

/**
 * The questionnaire around the caller: the item showing, how far along it is,
 * the answers, and where any item stands. For a part of your own that reads
 * them, such as a Next held back until the item is answered.
 */
function useQuestionnaire(): QuestionnaireReadout {
  const { item, position, count, answers, statusOf } = useQuestionnairePart('useQuestionnaire');
  return { item, position, count, answers, statusOf };
}

/**
 * A sequence of questions answered one at a time. The Root holds the items,
 * the one showing, the answers, what is required, and the moves between them;
 * whatever it sits in, a card, a dialog or a page, owns closing it.
 *
 * ```tsx
 * <Questionnaire.Root onSubmit={save}>
 *   <Questionnaire.Status />
 *   <Questionnaire.Item name="timing" required>
 *     <Questionnaire.Title>When should work begin?</Questionnaire.Title>
 *     <Questionnaire.Choices>
 *       <Questionnaire.Choice value="now">Start now</Questionnaire.Choice>
 *       <Questionnaire.Choice value="backlog">Add it to the backlog</Questionnaire.Choice>
 *     </Questionnaire.Choices>
 *     <Questionnaire.Error />
 *   </Questionnaire.Item>
 *   <Questionnaire.Actions>
 *     <Questionnaire.Previous />
 *     <Questionnaire.Next />
 *     <Questionnaire.Submit label="Save plan" />
 *   </Questionnaire.Actions>
 * </Questionnaire.Root>
 * ```
 */
const Questionnaire = {
  Root,
  Status,
  Item,
  Title,
  Subtitle,
  Choices,
  Choice,
  Label,
  Hint,
  Input,
  Error: ErrorNote,
  Actions,
  Previous,
  Skip,
  Next,
  Submit,
  Reset,
};

export type {
  QuestionnaireMoveProps,
  QuestionnaireStatusProps,
  QuestionnaireStatusState,
} from './questionnaire-actions.component';
export type {
  QuestionnaireChoiceProps,
  QuestionnaireChoicesProps,
  QuestionnaireInputProps,
} from './questionnaire-choices.component';
export type { QuestionnaireShortcuts, QuestionnaireSubmitDetails } from './questionnaire-context';
export type {
  QuestionnaireAnswer,
  QuestionnaireAnswers,
  QuestionnaireItemStatus,
} from './questionnaire-control';
export type { QuestionnaireItemProps } from './questionnaire-item.component';
export type { QuestionnaireReadout, QuestionnaireRootProps };
export { Questionnaire, useQuestionnaire };
