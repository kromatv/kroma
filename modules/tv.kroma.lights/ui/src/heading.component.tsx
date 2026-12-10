import { Box, Icon, type IconName, Row, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

/** The heading of a part of the page: its mark, its name and what it asks. */
export function Heading({
  mark,
  title,
  hint,
}: Readonly<{ mark: ReactNode; title: string; hint: string }>) {
  return (
    <Row gap={14} mt={40} mb={16} align="center">
      {mark}
      <Box flex={1} gap={2}>
        <Text variant="subheading">{title}</Text>
        <Text variant="meta" color="textDim">
          {hint}
        </Text>
      </Box>
    </Row>
  );
}

/** A step's number in a round, or a check once it is done. */
export function StepMark({ step, done }: Readonly<{ step: number; done: boolean }>) {
  return (
    <Row center w={34} h={34} shrink={0} radius="pill" bg={done ? 'success/16' : 'accent/16'}>
      {done ? (
        <Icon name="check" size={18} thickness={2.4} color="success" />
      ) : (
        <Text variant="label" color="accent">
          {String(step)}
        </Text>
      )}
    </Row>
  );
}

/** A part of the page that is not a step, marked by a glyph in a round. */
export function GlyphMark({ name }: Readonly<{ name: IconName }>) {
  return (
    <Row center w={34} h={34} shrink={0} radius="pill" bg="tint/6">
      <Icon name={name} size={18} thickness={2} color="textMuted" />
    </Row>
  );
}
