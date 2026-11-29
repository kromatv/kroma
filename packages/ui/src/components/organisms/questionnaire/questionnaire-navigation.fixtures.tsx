import { useState } from 'react';
import { z } from 'zod';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { Card } from '#ui/components/molecules/card';
import {
  Questionnaire,
  type QuestionnaireStatusState,
  useQuestionnaire,
} from './questionnaire.component';
import { DEPTH } from './questionnaire.fixture';
import { CHECKPOINTS, EXECUTION, PERMISSIONS, WORKFLOW } from './questionnaire-navigation.fixture';
import {
  CardQuestion,
  Flow,
  Moves,
  type OnSubmit,
  Questions,
  Submitted,
  summaryOf,
} from './questionnaire.fixtures';
import type { QuestionnaireAnswers } from './questionnaire-control';

const RESPONSE = z
  .object({ detail: z.enum(['summary', 'complete']), audience: z.enum(['team', 'public']) })
  .refine((answers) => answers.audience !== 'public' || answers.detail !== 'summary', {
    message: 'Public answers need enough context. Choose a complete answer.',
    path: ['detail'],
  });

type Errors = Readonly<Record<string, string>>;

const NO_ERRORS: Errors = {};

function errorsOf(answers: QuestionnaireAnswers): Errors {
  const result = RESPONSE.safeParse(answers);
  if (result.success) {
    return NO_ERRORS;
  }
  return Object.fromEntries(
    result.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
  );
}

const fraction = ({ position, count }: QuestionnaireStatusState) => (
  <Text variant="meta" color="textDim">{`${position} / ${count}`}</Text>
);

function useDepthCheck(onValid: OnSubmit) {
  const [item, setItem] = useState('detail');
  const [errors, setErrors] = useState(NO_ERRORS);
  const submit: OnSubmit = (answers, details) => {
    const found = errorsOf(answers);
    setErrors(found);
    const [first] = Object.keys(found);
    if (first === undefined) {
      onValid(answers, details);
      return;
    }
    setItem(first);
  };
  return { item, setItem, errors, clear: () => setErrors(NO_ERRORS), submit };
}

function DepthCard({ onSubmit }: Readonly<{ onSubmit: OnSubmit }>) {
  const check = useDepthCheck(onSubmit);
  return (
    <Questionnaire.Root
      item={check.item}
      onItemChange={check.setItem}
      onValueChange={check.clear}
      onSubmit={check.submit}
    >
      <Card.Root>
        {DEPTH.map((asked) => (
          <CardQuestion
            key={asked.name}
            asked={asked}
            error={check.errors[asked.name]}
            face={fraction}
          />
        ))}
        <Card.Footer>
          <Questionnaire.Actions>
            <Moves submit="Validate answers" />
          </Questionnaire.Actions>
        </Card.Footer>
      </Card.Root>
    </Questionnaire.Root>
  );
}

export function ResponseDepth() {
  return (
    <Submitted
      title="Agent response configured"
      summary={summaryOf([
        ['Detail', 'detail'],
        ['Audience', 'audience'],
      ])}
    >
      {(onSubmit) => <DepthCard onSubmit={onSubmit} />}
    </Submitted>
  );
}

export function Checkpoint() {
  const [item, setItem] = useState('scope');
  return (
    <Box gap={16}>
      <Text variant="meta" color="textDim">
        {`Current checkpoint: ${CHECKPOINTS[item] ?? item}`}
      </Text>
      <Flow
        asked={WORKFLOW}
        said="Agent workflow configured"
        fields={[
          ['Scope', 'scope'],
          ['Verification', 'checks'],
          ['Output', 'output'],
        ]}
        head={<Questionnaire.Status />}
        item={item}
        onItemChange={setItem}
      >
        <Moves submit="Save workflow" />
      </Flow>
    </Box>
  );
}

export function ExecutionPlan() {
  const [runtime, setRuntime] = useState('local');
  return (
    <Flow
      asked={EXECUTION}
      said="Execution plan saved"
      fields={[
        ['Runtime', 'runtime'],
        ['Environment', 'environment'],
        ['Approval', 'approval'],
      ]}
      head={<Questionnaire.Status />}
      off={runtime === 'cloud' ? [] : ['environment']}
      defaultValue={{ runtime: 'local' }}
      onValueChange={(next) =>
        setRuntime(typeof next.runtime === 'string' ? next.runtime : 'local')
      }
    >
      <Moves submit="Save execution plan" />
    </Flow>
  );
}

function HeldMoves() {
  const { item, statusOf } = useQuestionnaire();
  const unanswered = statusOf(item) === 'unanswered';
  return (
    <>
      <Questionnaire.Previous />
      <Questionnaire.Next disabled={unanswered} />
      <Questionnaire.Submit label="Save permissions" disabled={unanswered} />
    </>
  );
}

export function Permissions() {
  return (
    <Submitted
      title="Permissions saved"
      summary={summaryOf([
        ['Permission', 'permission'],
        ['Verification', 'verification'],
      ])}
    >
      {(onSubmit) => (
        <Questionnaire.Root defaultItem="permission" onSubmit={onSubmit}>
          <Questionnaire.Status />
          <Questions asked={PERMISSIONS} />
          <Questionnaire.Actions>
            <HeldMoves />
          </Questionnaire.Actions>
        </Questionnaire.Root>
      )}
    </Submitted>
  );
}

export function Checkpoints({ position, count }: Readonly<QuestionnaireStatusState>) {
  return (
    <Box gap={8}>
      <Box row gap={4}>
        {Array.from({ length: count }, (_, at) => (
          <Box
            key={`checkpoint-${at + 1}`}
            flex
            h={6}
            radius="pill"
            bg={at < position ? 'accent' : 'surface3'}
          />
        ))}
      </Box>
      <Text variant="meta" color="textDim">{`Checkpoint ${position} of ${count}`}</Text>
    </Box>
  );
}
