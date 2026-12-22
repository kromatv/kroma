import type { PersonHit } from '@kromatv/client/media';
import { personSegment, sizedImageUrl } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Avatar, Box, Focusable, Row, styles, Text, useStyles } from '@kromatv/ui/kit';
import { ResultsBand } from '#web/features/requests/search/results-band.component';
import { imageUrl } from '#web/shared/lib/connection/api';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

const FACE_WIDTH = 56;

const sDefinition = styles({
  person: {
    row: true,
    align: 'center',
    gap: 12,
    ps: 6,
    pe: 18,
    py: 6,
    radius: 'pill',
    bg: 'white/6',
    borderWidth: 1,
    borderColor: 'white/10',
    maxW: 280,
  },
});

function PersonChip({ person }: Readonly<{ person: PersonHit }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Focusable label={person.name} style={s.person} asChild>
      <RouteLink to="/people/$person" params={{ person: personSegment(person) }}>
        <Avatar
          name={person.name}
          src={sizedImageUrl(imageUrl(person.profileUrl), FACE_WIDTH)}
          size={FACE_WIDTH}
          circle
        />
        <Box minW={0}>
          <Text variant="label" lines={1}>
            {person.name}
          </Text>
          <Text variant="meta" color="textMuted" lines={1}>
            {t('person.titleCount', { count: person.titles })}
          </Text>
        </Box>
      </RouteLink>
    </Focusable>
  );
}

/** The people a search found. Nothing at all when it found none. */
export function PeopleBand({ people }: Readonly<{ people: readonly PersonHit[] }>) {
  const t = useT();
  if (people.length === 0) {
    return null;
  }
  return (
    <ResultsBand
      label={t('search.people')}
      heading={
        <Text variant="title" mb={16}>
          {t('search.people')}
        </Text>
      }
    >
      <Row wrap gap={12}>
        {people.map((person) => (
          <PersonChip key={person.tmdbId ?? person.name} person={person} />
        ))}
      </Row>
    </ResultsBand>
  );
}
