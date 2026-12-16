import { type ReactNode, useContext, useEffect, useMemo, useRef } from 'react';
import { Box } from '#ui/components/atoms/box';
import { CheckboxFace, type CheckboxSize } from '#ui/components/atoms/checkbox';
import type { FocusHandle } from '#ui/components/atoms/focusable';
import { Kbd } from '#ui/components/atoms/kbd';
import { RadioFace } from '#ui/components/atoms/radio';
import { TextField } from '#ui/components/atoms/text-field';
import { ListRow } from '#ui/components/molecules/list-row';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { partsOf } from '#ui/lib/parts/parts';
import {
  ChoicesContext,
  useChoicesPart,
  useItemPart,
  useQuestionnairePart,
} from './questionnaire-context';
import { picked } from './questionnaire-control';
import { shortcutOf } from './questionnaire-keys';
import { Line } from './questionnaire-line.component';
import { useQuestionnaireShortcuts } from './questionnaire-shortcuts.hook';

const FACE: Record<ControlSize, CheckboxSize> = { sm: 'sm', md: 'sm', tv: 'tv' };

interface QuestionnaireChoicesProps {
  /** The `<Questionnaire.Choice>`s, then a `<Questionnaire.Input>` for an answer
   *  of the reader's own. Only a DIRECT choice gets a shortcut key and can take
   *  the focus when the item arrives. */
  children?: ReactNode;
}

/** The answers an item offers: a radio group, or a group of checkboxes under
 *  the item's `multiple`. */
function Choices({ children }: Readonly<QuestionnaireChoicesProps>) {
  const { answers, shortcuts, engaged, answer, toggle } = useQuestionnairePart('Choices');
  const { name, multiple, label } = useItemPart('Choices');
  const values = useMemo(
    () => partsOf(children, Choice).map((each) => each.props.value),
    [children],
  );
  const held = answers[name];
  const state = useMemo(
    () => ({
      values,
      target: values.find((value) => picked(held, value)) ?? values[0],
      keyOf: (value: string) => shortcutOf(shortcuts, values.indexOf(value)),
    }),
    [values, held, shortcuts],
  );
  const pick = (value: string) => (multiple ? toggle(name, value) : answer(name, value));
  useQuestionnaireShortcuts({ mode: shortcuts, values, engaged, pick });
  return (
    <ChoicesContext value={state}>
      <Box role={multiple ? 'group' : 'radiogroup'} accessibilityLabel={label} gap={8}>
        {children}
      </Box>
    </ChoicesContext>
  );
}

function useLanding(value: string) {
  const { landing } = useQuestionnairePart('Choice');
  const { target } = useChoicesPart('Choice');
  const lands = target === value;
  const handle = useRef<FocusHandle>(null);
  useEffect(() => {
    if (lands && landing > 0) {
      handle.current?.focus();
    }
  }, [lands, landing]);
  return handle;
}

function ChoiceKey({ value }: Readonly<{ value: string }>) {
  const key = useChoicesPart('Choice').keyOf(value);
  if (key === undefined) {
    return null;
  }
  return (
    <ListRow.Trailing>
      <Kbd>{key}</Kbd>
    </ListRow.Trailing>
  );
}

interface QuestionnaireChoiceProps {
  /** What the item's answer holds when this choice is picked. */
  value: string;
  disabled?: boolean;
  /** The row: plain text is its label; a `<Questionnaire.Label>` and a
   *  `<Questionnaire.Hint>` under it make two lines. */
  children?: ReactNode;
}

/** One answer. The whole row is the control, one D-pad stop, and the radio or
 *  checkbox at its start is a face. */
function Choice({ value, disabled, children }: Readonly<QuestionnaireChoiceProps>) {
  const s = useStyles(sDefinition);
  const { answers, size, answer, toggle } = useQuestionnairePart('Choice');
  const { name, multiple } = useItemPart('Choice');
  const handle = useLanding(value);
  const on = picked(answers[name], value);
  const Face = multiple ? CheckboxFace : RadioFace;
  return (
    <ListRow.Root
      size={size}
      ground="surface"
      role={multiple ? 'checkbox' : 'radio'}
      checked={on}
      chevron={false}
      disabled={disabled}
      focusHandle={handle}
      onPress={() => (multiple ? toggle(name, value) : answer(name, value))}
      style={on ? s.chosen : undefined}
    >
      <ListRow.Leading>
        <Face checked={on} size={FACE[size]} />
      </ListRow.Leading>
      {typeof children === 'string' ? <Label>{children}</Label> : children}
      <ChoiceKey value={value} />
    </ListRow.Root>
  );
}

/** The choice's name: one line, or two where it runs long. */
function Label({ children }: Readonly<{ children: ReactNode }>) {
  return <Line part="Label">{children}</Line>;
}

/** The quieter line under the label: what picking the choice means. */
function Hint({ children }: Readonly<{ children: ReactNode }>) {
  return <Line part="Hint">{children}</Line>;
}

interface QuestionnaireInputProps {
  /** Names the entry to assistive tech. A placeholder is not a name. */
  label: string;
  placeholder?: string;
}

/** An answer the reader writes, on an item that holds one. Beside choices it
 *  is the answer none of them gives: writing replaces the pick, and a pick
 *  empties it. */
function Input({ label, placeholder }: Readonly<QuestionnaireInputProps>) {
  const { answers, size, answer } = useQuestionnairePart('Input');
  const { name, invalid } = useItemPart('Input');
  const choices = useContext(ChoicesContext);
  const held = answers[name];
  const written = typeof held === 'string' && !(choices?.values.includes(held) ?? false);
  return (
    <TextField
      label={label}
      placeholder={placeholder}
      size={size}
      invalid={invalid}
      value={written ? held : ''}
      onValueChange={(next) => answer(name, next)}
    />
  );
}

const sDefinition = styles({
  chosen: { bg: 'accentSoft', border: 'accent' },
});

export type { QuestionnaireChoiceProps, QuestionnaireChoicesProps, QuestionnaireInputProps };
export { Choice, Choices, Hint, Input, Label };
