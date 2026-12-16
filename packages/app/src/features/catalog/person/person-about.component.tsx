import type { PersonFact } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, DataField, ExpandableText, Section, Text } from '@kromatv/ui/kit';

/** A person's credited roles and how many of their titles the library holds, on one line. */
export function RoleLine({
  roles,
  titleCount,
}: Readonly<{ roles: readonly string[]; titleCount: number }>) {
  const t = useT();

  return (
    <Box row wrap align="center" gap={8}>
      {roles.length > 0 ? (
        <>
          <Text variant="meta" color="accent">
            {roles.join(' · ')}
          </Text>
          <Text variant="meta" color="textDim">
            ·
          </Text>
        </>
      ) : null}
      <Text variant="meta" color="textMuted">
        {t('person.titleCount', { count: titleCount })}
      </Text>
    </Box>
  );
}

/** The life facts the provider filled in, as labelled values. */
export function FactList({
  facts,
  size,
}: Readonly<{ facts: readonly PersonFact[]; size: 'sm' | 'md' }>) {
  return facts.map((fact) => (
    <DataField.Root key={fact.key} size={size}>
      <DataField.Label>{fact.label}</DataField.Label>
      <DataField.Value>{fact.value}</DataField.Value>
    </DataField.Root>
  ));
}

/** A person's biography under its heading, clamped to `lines` until it is opened. */
export function Biography({ text, lines }: Readonly<{ text: string; lines: number }>) {
  const t = useT();

  return (
    <Box gap={8}>
      <Section.Title>{t('person.biography')}</Section.Title>
      <ExpandableText lines={lines} color="textMuted" moreLabel={t('person.readMore')}>
        {text}
      </ExpandableText>
    </Box>
  );
}
