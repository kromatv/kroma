import { type ReactNode, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { Text } from '#ui/components/atoms/text';
import { Card } from '#ui/components/molecules/card';
import { Dialog } from '#ui/components/organisms/dialog';
import { Select } from '#ui/components/organisms/select';
import {
  Questionnaire,
  type QuestionnaireAnswers,
  type QuestionnaireRootProps,
  type QuestionnaireShortcuts,
  type QuestionnaireStatusProps,
  type QuestionnaireSubmitDetails,
} from './questionnaire.component';
import { ACTION, type Asked, CLARIFY, PLAN, TASK } from './questionnaire.fixture';

export type OnSubmit = NonNullable<QuestionnaireRootProps['onSubmit']>;

type Summary = (answers: QuestionnaireAnswers, details: QuestionnaireSubmitDetails) => string;

type Field = readonly [label: string, name: string];

const spelled = (answer: QuestionnaireAnswers[string] | undefined) =>
  typeof answer === 'string' ? answer : (answer ?? []).join(', ') || 'None';

export const summaryOf =
  (fields: readonly Field[]): Summary =>
  (answers, { skipped }) =>
    fields
      .map(
        ([label, name]) =>
          `${label}: ${skipped.includes(name) ? 'Skipped' : spelled(answers[name])}`,
      )
      .join(' · ');

function Answers({ asked }: Readonly<{ asked: Asked }>) {
  const input = asked.input ? (
    <Questionnaire.Input label={asked.input.label} placeholder={asked.input.placeholder} />
  ) : null;
  if (!asked.choices) {
    return input;
  }
  return (
    <Questionnaire.Choices>
      {asked.choices.map((choice) => (
        <Questionnaire.Choice key={choice.value} value={choice.value}>
          <Questionnaire.Label>{choice.label}</Questionnaire.Label>
          {choice.hint ? <Questionnaire.Hint>{choice.hint}</Questionnaire.Hint> : null}
        </Questionnaire.Choice>
      ))}
      {input}
    </Questionnaire.Choices>
  );
}

export function Question({
  asked,
  disabled,
  error,
}: Readonly<{ asked: Asked; disabled?: boolean; error?: string }>) {
  return (
    <Questionnaire.Item
      name={asked.name}
      required={asked.required}
      multiple={asked.multiple}
      disabled={disabled}
      invalid={error !== undefined}
    >
      <Questionnaire.Title>{asked.title}</Questionnaire.Title>
      {asked.subtitle ? <Questionnaire.Subtitle>{asked.subtitle}</Questionnaire.Subtitle> : null}
      <Answers asked={asked} />
      <Questionnaire.Error>{error}</Questionnaire.Error>
    </Questionnaire.Item>
  );
}

const NONE: readonly string[] = [];

export function Questions({
  asked,
  off = NONE,
}: Readonly<{ asked: readonly Asked[]; off?: readonly string[] }>) {
  return asked.map((each) => (
    <Question key={each.name} asked={each} disabled={off.includes(each.name)} />
  ));
}

export function Moves({ submit }: Readonly<{ submit: string }>) {
  return (
    <>
      <Questionnaire.Previous />
      <Questionnaire.Skip />
      <Questionnaire.Next />
      <Questionnaire.Submit label={submit} />
    </>
  );
}

export function Submitted({
  title,
  summary,
  children,
}: Readonly<{ title: string; summary: Summary; children: (onSubmit: OnSubmit) => ReactNode }>) {
  const [said, setSaid] = useState<string | null>(null);
  return (
    <Box gap={16}>
      {children((answers, details) => setSaid(summary(answers, details)))}
      {said === null ? null : (
        <Box gap={2}>
          <Text variant="label">{title}</Text>
          <Text variant="meta" color="textDim">
            {said}
          </Text>
        </Box>
      )}
    </Box>
  );
}

interface FlowProps extends Omit<QuestionnaireRootProps, 'onSubmit'> {
  asked: readonly Asked[];
  said: string;
  fields: readonly Field[];
  head?: ReactNode;
  off?: readonly string[];
}

export function Flow({ asked, said, fields, head, off, children, ...root }: Readonly<FlowProps>) {
  return (
    <Submitted title={said} summary={summaryOf(fields)}>
      {(onSubmit) => (
        <Questionnaire.Root {...root} onSubmit={onSubmit}>
          {head}
          <Questions asked={asked} off={off} />
          <Questionnaire.Actions>{children}</Questionnaire.Actions>
        </Questionnaire.Root>
      )}
    </Submitted>
  );
}

const PLAN_FIELDS: readonly Field[] = [
  ['Direction', 'direction'],
  ['Progress signals', 'signals'],
  ['Timing', 'timing'],
];

export function Plan(props: Readonly<Omit<QuestionnaireRootProps, 'children'>>) {
  return (
    <Questionnaire.Root defaultItem="direction" shortcuts="letters" {...props}>
      <Questionnaire.Status />
      <Questions asked={PLAN} />
      <Questionnaire.Actions>
        <Moves submit="Save plan" />
      </Questionnaire.Actions>
    </Questionnaire.Root>
  );
}

export function PlanDemo(props: Readonly<Omit<QuestionnaireRootProps, 'children' | 'onSubmit'>>) {
  return (
    <Submitted title="Agent plan saved" summary={summaryOf(PLAN_FIELDS)}>
      {(onSubmit) => <Plan {...props} onSubmit={onSubmit} />}
    </Submitted>
  );
}

type ShortcutStyle = QuestionnaireShortcuts | 'none';

const STYLES: readonly ShortcutStyle[] = ['none', 'letters', 'numbers'];

const styleNamed = (next: string) => STYLES.find((each) => each === next) ?? 'none';

const styleOf = (shortcuts: ShortcutStyle) => (shortcuts === 'none' ? undefined : shortcuts);

export function ShortcutStyles() {
  const [shortcuts, setShortcuts] = useState<ShortcutStyle>('letters');
  return (
    <Box gap={16}>
      <Select.Root
        label="Shortcut style"
        value={shortcuts}
        onValueChange={(next) => setShortcuts(styleNamed(next))}
      >
        <Select.Trigger />
        <Select.Item value="none">No shortcuts</Select.Item>
        <Select.Item value="letters">Letters</Select.Item>
        <Select.Item value="numbers">Numbers</Select.Item>
      </Select.Root>
      <Flow
        asked={ACTION}
        said="Next action selected"
        fields={[['Action', 'action']]}
        shortcuts={styleOf(shortcuts)}
      >
        <Questionnaire.Submit label="Confirm action" />
      </Flow>
    </Box>
  );
}

export function CardQuestion({
  asked,
  error,
  face,
}: Readonly<{
  asked: Asked;
  error?: string;
  face?: NonNullable<QuestionnaireStatusProps['children']>;
}>) {
  return (
    <Questionnaire.Item name={asked.name} required={asked.required} invalid={error !== undefined}>
      <Card.Header>
        <Questionnaire.Title>{asked.title}</Questionnaire.Title>
        <Questionnaire.Subtitle>{asked.subtitle}</Questionnaire.Subtitle>
        <Card.Actions>
          <Questionnaire.Status>{face}</Questionnaire.Status>
        </Card.Actions>
      </Card.Header>
      <Card.Body>
        <Answers asked={asked} />
        <Questionnaire.Error>{error}</Questionnaire.Error>
      </Card.Body>
    </Questionnaire.Item>
  );
}

export function TaskCard({ onSubmit }: Readonly<{ onSubmit: OnSubmit }>) {
  return (
    <Questionnaire.Root defaultItem="task" shortcuts="numbers" onSubmit={onSubmit}>
      <Card.Root>
        {TASK.map((asked) => (
          <CardQuestion key={asked.name} asked={asked} />
        ))}
        <Card.Footer>
          <Questionnaire.Actions>
            <Moves submit="Create task" />
          </Questionnaire.Actions>
        </Card.Footer>
      </Card.Root>
    </Questionnaire.Root>
  );
}

export function TaskCardDemo() {
  return (
    <Submitted
      title="Agent task created"
      summary={summaryOf([
        ['Task', 'task'],
        ['Handoff', 'output'],
      ])}
    >
      {(onSubmit) => <TaskCard onSubmit={onSubmit} />}
    </Submitted>
  );
}

function Clarification({
  onSubmit,
  onCancel,
}: Readonly<{ onSubmit: OnSubmit; onCancel: () => void }>) {
  return (
    <Questionnaire.Root defaultItem="scope" onSubmit={onSubmit}>
      <Questionnaire.Status />
      <Questions asked={CLARIFY} />
      <Questionnaire.Actions>
        <Button variant="outline" label="Cancel" onPress={onCancel} />
        <Moves submit="Send answer" />
      </Questionnaire.Actions>
    </Questionnaire.Root>
  );
}

const CLARIFY_FIELDS: readonly Field[] = [
  ['Scope', 'scope'],
  ['Verification', 'tests'],
];

export function ClarificationDialog() {
  const [open, setOpen] = useState(false);
  return (
    <Submitted title="Clarification sent" summary={summaryOf(CLARIFY_FIELDS)}>
      {(onSubmit) => (
        <Box align="flex-start">
          <Button variant="outline" label="Open clarification" onPress={() => setOpen(true)} />
          <Dialog.Root open={open} onClose={() => setOpen(false)} title="Clarification" titleHidden>
            <Clarification
              onCancel={() => setOpen(false)}
              onSubmit={(answers, details) => {
                setOpen(false);
                onSubmit(answers, details);
              }}
            />
          </Dialog.Root>
        </Box>
      )}
    </Submitted>
  );
}
