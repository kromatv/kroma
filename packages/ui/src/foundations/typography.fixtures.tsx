import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Divider } from '#ui/components/atoms/divider';
import { Text } from '#ui/components/atoms/text';
import { List } from '#ui/components/molecules/list';
import { Table } from '#ui/components/organisms/table';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import type { TypeSpec } from '#ui/core/tokens';

const sDefinition = styles({
  italic: { fontStyle: 'italic' },
  underline: { textDecorationLine: 'underline' },
});

const TREASURY = [
  { treasury: 'Empty', happiness: 'Overflowing' },
  { treasury: 'Modest', happiness: 'Satisfied' },
  { treasury: 'Full', happiness: 'Ecstatic' },
];

const LEVELS = [
  '1st level of puns: 5 gold coins',
  '2nd level of jokes: 10 gold coins',
  '3rd level of one-liners : 20 gold coins',
];

export const SPECIMEN = 'Blade Runner 2049';

export function tracking(em: number | undefined) {
  if (em === undefined) {
    return '';
  }
  const sign = em > 0 ? '+' : '';
  return ` · ${sign}${em}em`;
}

export function metrics(spec: TypeSpec) {
  const leading = `${Math.round(spec.size * spec.ratio)} (${spec.ratio})`;
  return `${spec.size} / ${spec.weight} · ${leading}${tracking(spec.em)}`;
}

export function Row({
  name,
  detail,
  children,
}: Readonly<{ name: string; detail: string; children: React.ReactNode }>) {
  return (
    <Box row align="baseline" gap={24}>
      <Box w={132} shrink={0}>
        <Text variant="meta" color="textDim">
          {name}
        </Text>
        <Text variant="overline" color="textMuted">
          {detail}
        </Text>
      </Box>
      {children}
    </Box>
  );
}

export function Section({
  title,
  hint,
  children,
}: Readonly<{ title: string; hint: string; children: React.ReactNode }>) {
  return (
    <Box gap={18}>
      <Box gap={4}>
        <Text variant="overline" color="accentText">
          {title}
        </Text>
        <Text variant="meta" color="textDim" maxW={620}>
          {hint}
        </Text>
      </Box>
      {children}
    </Box>
  );
}

export function SectionHeading({ children }: Readonly<{ children: string }>) {
  return (
    <Box gap={8}>
      <Text variant="heading" accessibilityRole="header">
        {children}
      </Text>
      <Divider />
    </Box>
  );
}

export function Blockquote({ children }: Readonly<{ children: string }>) {
  const s = useStyles(sDefinition);
  return (
    <Box row gap={22}>
      <Box w={2} bg="border" />
      <Text shrink={1} style={s.italic}>
        {children}
      </Text>
    </Box>
  );
}

export function InlineLink({ children }: Readonly<{ children: ReactNode }>) {
  const s = useStyles(sDefinition);
  return (
    <Text color="accentText" style={s.underline}>
      {children}
    </Text>
  );
}

export function InlineCode({ children }: Readonly<{ children: string }>) {
  return (
    <Box self="flex-start" px={5} py={2} radius="xs" bg="surface3">
      <Text variant="label" font="mono">
        {children}
      </Text>
    </Box>
  );
}

export function TreasuryTable() {
  return (
    <Table.Root label="The treasury and the people">
      <Table.Header>
        <Table.Row>
          <Table.Cell>King's Treasury</Table.Cell>
          <Table.Cell>People's happiness</Table.Cell>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {TREASURY.map((row) => (
          <Table.Row key={row.treasury}>
            <Table.Cell>{row.treasury}</Table.Cell>
            <Table.Cell>{row.happiness}</Table.Cell>
          </Table.Row>
        ))}
      </Table.Body>
    </Table.Root>
  );
}

export function JokeTaxList() {
  return (
    <List.Root label="The joke tax">
      {LEVELS.map((level) => (
        <List.Item key={level}>{level}</List.Item>
      ))}
    </List.Root>
  );
}
