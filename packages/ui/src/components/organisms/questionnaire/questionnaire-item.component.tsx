import { type ReactNode, useLayoutEffect, useMemo } from 'react';
import { Animated } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { nameOf } from '#ui/lib/a11y/name-of';
import { useFadeRise } from '#ui/lib/motion/use-fade-rise.hook';
import { useTDefault } from '#ui/services/i18n';
import {
  ItemContext,
  type QuestionnaireMember,
  useItemPart,
  useQuestionnairePart,
} from './questionnaire-context';
import { Line } from './questionnaire-line.component';

interface QuestionnaireItemProps {
  /** The key its answer is kept under, and what `item` names to show it. */
  name: string;
  /** Next and Submit refuse to pass it unanswered, and its `<Questionnaire.Error>`
   *  says why. Left out, the item can be skipped. */
  required?: boolean;
  /** The answer is a list: each choice is a checkbox rather than a radio. */
  multiple?: boolean;
  /** The item does not apply: the moves pass over it, the status leaves it out
   *  of the count, and Submit does not check it. */
  disabled?: boolean;
  /** Shows the item's `<Questionnaire.Error>`, for a check of your own. */
  invalid?: boolean;
  /** Names the item to assistive tech. Defaults to the first plain text under
   *  it, which is its title. */
  label?: string;
  /** The item's parts, at any depth: a `<Questionnaire.Title>`, its
   *  `<Questionnaire.Choices>` or `<Questionnaire.Input>`, a
   *  `<Questionnaire.Error>`. Drawn only while the item is the one showing. */
  children?: ReactNode;
}

function useMembership({ name, required, disabled }: Readonly<QuestionnaireMember>) {
  const { place, drop } = useQuestionnairePart('Item');
  useLayoutEffect(() => {
    place({ name, required, disabled });
  }, [place, name, required, disabled]);
  useLayoutEffect(() => () => drop(name), [drop, name]);
}

function useItemState({
  name,
  multiple = false,
  invalid = false,
  label,
  children,
}: Readonly<QuestionnaireItemProps>) {
  const { flagged } = useQuestionnairePart('Item');
  const named = label ?? nameOf(children);
  const refused = invalid || flagged(name);
  return useMemo(
    () => ({ name, multiple, invalid: refused, label: named }),
    [name, multiple, refused, named],
  );
}

/** One question. Every item joins the questionnaire by rendering, wherever it
 *  sits, and only the one showing draws: it fades and rises in as it arrives. */
function Item(props: Readonly<QuestionnaireItemProps>) {
  const { name, required = false, disabled = false, children } = props;
  const { item } = useQuestionnairePart('Item');
  useMembership({ name, required, disabled });
  const state = useItemState(props);
  const active = item === name && !disabled;
  const fade = useFadeRise(active);
  if (!active) {
    return null;
  }
  return (
    <ItemContext value={state}>
      <Animated.View style={fade.style}>
        <Box role="group" accessibilityLabel={state.label} gap={12}>
          {children}
        </Box>
      </Animated.View>
    </ItemContext>
  );
}

function ItemLine({
  part,
  children,
}: Readonly<{ part: 'Title' | 'Subtitle'; children: ReactNode }>) {
  useItemPart(part);
  return <Line part={part}>{children}</Line>;
}

/** The question, and the item's heading. */
function Title({ children }: Readonly<{ children: ReactNode }>) {
  return <ItemLine part="Title">{children}</ItemLine>;
}

/** One sentence under the question, where the question alone is not enough. */
function Subtitle({ children }: Readonly<{ children: ReactNode }>) {
  return <ItemLine part="Subtitle">{children}</ItemLine>;
}

/** Why the item was refused: the kit's own words for a required item left
 *  unanswered, or yours. Drawn only while the item is invalid. */
function ErrorNote({ children }: Readonly<{ children?: ReactNode }>) {
  const { invalid } = useItemPart('Error');
  const t = useTDefault();
  if (!invalid) {
    return null;
  }
  return (
    <Text variant="meta" color="danger" accessibilityRole="alert">
      {children ?? t('questionnaire.required')}
    </Text>
  );
}

export type { QuestionnaireItemProps };
export { ErrorNote, Item, Subtitle, Title };
