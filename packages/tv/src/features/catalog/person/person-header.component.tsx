import type { PersonDetail } from '@kromatv/client/media';
import { personFacts } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import {
  Avatar,
  Box,
  Chip,
  DataField,
  FocusColumn,
  type FocusHandle,
  FocusSlot,
  ScrollArea,
  styles,
  Text,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { UNDER_TOP_NAV } from '#tv/features/catalog/screen-style';

// So the biography cannot push the filmography off the screen.
const CLAMP_LINES = 4;
const EXPANDED_H = 540;
// Counted in characters: measuring text costs a layout pass.
const EXPANDABLE_CHARS = 340;
const MEASURE = 880;
const ROOM = 20;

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

        {biography ? <Biography text={biography} /> : null}
      </FocusColumn>
    </Box>
  );
}

const readOn = (area: FocusHandle | null) => area?.focus();

function WholeBiography({ text }: Readonly<{ text: string }>) {
  const t = useT();
  return (
    <ScrollArea
      focusable
      focusHandle={readOn}
      label={t('person.biography')}
      maxH={EXPANDED_H}
      mx={-ROOM}
      radius="lg"
    >
      <Box px={ROOM} py={8}>
        <Text variant="bodyTv" color="text/82">
          {text}
        </Text>
      </Box>
    </ScrollArea>
  );
}

function Biography({ text }: Readonly<{ text: string }>) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  return (
    <Box gap={14} mt={6} maxW={MEASURE}>
      <FocusSlot>
        {expanded ? (
          <WholeBiography text={text} />
        ) : (
          <Text lines={CLAMP_LINES} variant="bodyTv" color="text/82">
            {text}
          </Text>
        )}
      </FocusSlot>
      {text.length > EXPANDABLE_CHARS ? (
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
  );
}

const s = styles({
  copy: { minWidth: 0, flex: 1, gap: 8 },
});
