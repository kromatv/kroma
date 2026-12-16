import type { PersonDetail } from '@kromatv/client/media';
import { personFacts } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import {
  Avatar,
  Box,
  Chip,
  DataField,
  FocusColumn,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { TITLE, UNDER_TOP_NAV } from '#tv/features/catalog/screen-style';

// Clamped so the biography can't push the filmography's poster grid off screen.
const CLAMP_LINES = 4;
const EXPANDED_LINES = 12;
// Character-counted rather than measured: measuring text costs a layout pass
// on every target.
const EXPANDABLE_CHARS = 340;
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
  const s = useStyles(sDefinition);
  const t = useT();
  const locale = useLocale();
  const [expanded, setExpanded] = useState(false);
  const facts = personFacts(t, detail, locale);
  const biography = detail?.biography?.trim() || null;
  const expandable = !!biography && biography.length > EXPANDABLE_CHARS;

  return (
    <Box row gap={32} px={64} pt={UNDER_TOP_NAV} pb={20}>
      <Avatar name={name} src={photo} size={132} circle />
      <FocusColumn style={s.copy}>
        {roles.length ? (
          <Text variant="overlineTv" color="accentText">
            {roles.join(' · ')}
          </Text>
        ) : null}
        <Text variant="hero" style={TITLE}>
          {name}
        </Text>
        {titleCount === null ? null : (
          <Text variant="labelTv" color="textMuted">
            {t('person.titleCount', { count: titleCount })}
          </Text>
        )}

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
          <Box gap={14} mt={6} maxW={MEASURE}>
            <Text lines={expanded ? EXPANDED_LINES : CLAMP_LINES} variant="bodyTv" color="text/82">
              {biography}
            </Text>
            {expandable ? (
              <Box row>
                <Chip
                  variant="surface"
                  size="tv"
                  focusScale={1.05}
                  expanded={expanded}
                  label={expanded ? t('person.readLess') : t('person.readMore')}
                  onPress={() => setExpanded((v) => !v)}
                />
              </Box>
            ) : null}
          </Box>
        ) : null}
      </FocusColumn>
    </Box>
  );
}

const sDefinition = styles({
  copy: { minWidth: 0, flex: 1, gap: 8 },
});
