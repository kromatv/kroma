import type { MessageKey } from '@kromatv/i18n';
import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button, type ButtonProps } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import { a11yValue } from '#ui/lib/a11y/a11y';
import { useTDefault } from '#ui/services/i18n';
import { type QuestionnaireState, useQuestionnairePart } from './questionnaire-context';

interface QuestionnaireStatusState {
  /** One-based, among the items that apply. */
  position: number;
  count: number;
}

interface QuestionnaireStatusProps {
  /** A face of your own for how far along the questionnaire is. Left out, it
   *  reads `Question 2 of 4` in the screen's language. */
  children?: (state: QuestionnaireStatusState) => ReactNode;
}

/** How far along the questionnaire is, announced as a progress bar. */
function Status({ children }: Readonly<QuestionnaireStatusProps>) {
  const { position, count } = useQuestionnairePart('Status');
  const t = useTDefault();
  const where = t('questionnaire.status', { position, count });
  return (
    <Box
      role="progressbar"
      accessibilityLabel={where}
      {...a11yValue({ min: 0, max: count, now: position, text: where })}
    >
      {children ? (
        children({ position, count })
      ) : (
        <Text variant="overline" color="textDim">
          {where}
        </Text>
      )}
    </Box>
  );
}

/** The row of moves, at the end of the questionnaire. Each move draws only
 *  where it can be made. */
function Actions({ children }: Readonly<{ children?: ReactNode }>) {
  useQuestionnairePart('Actions');
  return (
    <Box row wrap align="center" justify="flex-end" gap={8}>
      {children}
    </Box>
  );
}

interface QuestionnaireMoveProps {
  /** The word on the button, which is also its accessible name. Defaults to
   *  the move's own, in the screen's language. */
  label?: string;
  /** Holds the move back where it would otherwise be made. */
  disabled?: boolean;
}

interface Move {
  face: Partial<ButtonProps>;
  word: MessageKey;
  shown: (q: QuestionnaireState) => boolean;
  act: (q: QuestionnaireState) => () => void;
  idle?: (q: QuestionnaireState) => boolean;
}

const MOVE = {
  Previous: {
    face: { variant: 'ghost', icon: 'chevron-left' },
    word: 'flow.previous',
    shown: (q) => q.canGoPrevious,
    act: (q) => q.previous,
  },
  Skip: {
    face: { variant: 'ghost' },
    word: 'questionnaire.skip',
    shown: (q) => q.optional && q.canGoNext,
    act: (q) => q.skip,
  },
  Next: {
    face: { iconRight: 'chevron-right' },
    word: 'flow.next',
    shown: (q) => q.canGoNext,
    act: (q) => q.next,
  },
  Submit: {
    face: {},
    word: 'questionnaire.submit',
    shown: (q) => !q.canGoNext,
    act: (q) => q.submit,
  },
  Reset: {
    face: { variant: 'outline' },
    word: 'questionnaire.reset',
    shown: () => true,
    act: (q) => q.reset,
    idle: (q) => !q.resettable,
  },
} as const satisfies Record<string, Move>;

function MoveButton({
  part,
  label,
  disabled = false,
}: Readonly<QuestionnaireMoveProps & { part: keyof typeof MOVE }>) {
  const q = useQuestionnairePart(part);
  const t = useTDefault();
  const move: Move = MOVE[part];
  if (!move.shown(q)) {
    return null;
  }
  return (
    <Button
      {...move.face}
      size={q.size}
      label={label ?? t(move.word)}
      disabled={disabled || (move.idle?.(q) ?? false)}
      onPress={move.act(q)}
    />
  );
}

/** Back to the item before. Drawn from the second item on. */
function Previous(props: Readonly<QuestionnaireMoveProps>) {
  return <MoveButton part="Previous" {...props} />;
}

/** Passes over an optional item on purpose and moves on. Drawn on an item
 *  that is not required, before the last. */
function Skip(props: Readonly<QuestionnaireMoveProps>) {
  return <MoveButton part="Skip" {...props} />;
}

/** On to the next item, once the one showing has an answer if it needs one.
 *  Drawn before the last item. */
function Next(props: Readonly<QuestionnaireMoveProps>) {
  return <MoveButton part="Next" {...props} />;
}

/** Hands the answers to `onSubmit`, or goes back to the first required item
 *  left unanswered. Drawn on the last item, in the place of Next. */
function Submit(props: Readonly<QuestionnaireMoveProps>) {
  return <MoveButton part="Submit" {...props} />;
}

/** Puts the answers back to `defaultValue`. It takes no press while nothing
 *  has changed. */
function Reset(props: Readonly<QuestionnaireMoveProps>) {
  return <MoveButton part="Reset" {...props} />;
}

export type { QuestionnaireMoveProps, QuestionnaireStatusProps, QuestionnaireStatusState };
export { Actions, Next, Previous, Reset, Skip, Status, Submit };
