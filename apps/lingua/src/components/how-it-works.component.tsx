import { Column, Row } from '@kromatv/ui/kit/atoms/box';
import { IconWell } from '@kromatv/ui/kit/atoms/icon-well';
import { Text } from '@kromatv/ui/kit/atoms/text';

const STEPS = [
  {
    icon: 'language',
    title: '1. Pick a language',
    hint: 'Open a project and the language you speak.',
  },
  {
    icon: 'pencil',
    title: '2. Translate',
    hint: 'Fix or add messages; each one saves as you go.',
  },
  {
    icon: 'git-pull-request',
    title: '3. Send',
    hint: 'Your changes reach the repository as your pull request.',
  },
] as const;

function Step({ step }: Readonly<{ step: (typeof STEPS)[number] }>) {
  return (
    <Row
      gap={12}
      align="flex-start"
      grow={1}
      shrink={1}
      basis={240}
      p={16}
      radius="xl"
      border="border"
    >
      <IconWell name={step.icon} size="sm" tone="accent" />
      <Column gap={2} shrink={1} minW={0}>
        <Text variant="label">{step.title}</Text>
        <Text variant="meta" color="textMuted">
          {step.hint}
        </Text>
      </Column>
    </Row>
  );
}

/** How a translation reaches a repository, in three steps. */
export function HowItWorks() {
  return (
    <Column gap={12}>
      <Text variant="overline" color="textDim">
        How it works
      </Text>
      <Row gap={12} wrap align="stretch">
        {STEPS.map((step) => (
          <Step key={step.title} step={step} />
        ))}
      </Row>
    </Column>
  );
}
