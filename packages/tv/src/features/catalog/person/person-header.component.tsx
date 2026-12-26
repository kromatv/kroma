import type { PersonDetail } from '@kromatv/client/media';
import { personFacts } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Avatar, Box, DataField, FocusColumn, styles, Text } from '@kromatv/ui/kit';
import { LongText } from '#tv/features/catalog/long-text.component';
import { UNDER_TOP_NAV } from '#tv/features/catalog/screen-style';

const MEASURE = 880;

/**
 * A person's identity block: portrait, roles, name, the life facts the
 * provider knows, and their biography. `detail` arrives after the screen has
 * already drawn (see `usePersonDetail`), so everything it feeds is additive.
 */
export function PersonHeader({
  name,
  roles,
  photo,
  titleCount,
  detail,
}: Readonly<{
  name: string;
  roles: string[];
  photo: string | null;
  titleCount: number | null;
  detail: PersonDetail | null;
}>) {
  const t = useT();
  const locale = useLocale();
  const facts = personFacts(t, detail, locale);
  const biography = detail?.biography?.trim() || null;

  return (
    <Box row gap={32} px={64} pt={UNDER_TOP_NAV} pb={20}>
      <Avatar name={name} src={photo} size={132} circle />
      <FocusColumn style={s.copy}>
        {roles.length ? (
          <Text variant="overlineTv" color="accentText">
            {roles.join(' · ')}
          </Text>
        ) : null}
        <Text variant="bannerTv">{name}</Text>
        {titleCount ? (
          <Text variant="labelTv" color="textMuted">
            {t('person.titleCount', { count: titleCount })}
          </Text>
        ) : null}

        {facts.length ? (
          <Box row wrap gap={40} mt={6}>
            {facts.map((f) => (
              <DataField.Root key={f.key} size="tv">
                <DataField.Label>{f.label}</DataField.Label>
                <DataField.Value>{f.value}</DataField.Value>
              </DataField.Root>
            ))}
          </Box>
        ) : null}

        {biography ? (
          <Box mt={6} maxW={MEASURE}>
            <LongText lines={4} kicker={t('person.biography')} title={name}>
              {biography}
            </LongText>
          </Box>
        ) : null}
      </FocusColumn>
    </Box>
  );
}

const s = styles({
  copy: { minWidth: 0, flex: 1, gap: 8 },
});
