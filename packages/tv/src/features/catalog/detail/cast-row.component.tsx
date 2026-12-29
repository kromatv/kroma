import { billing, type TitleCredits } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { AVATAR_GRADIENTS, Box, PersonCard, Rail, Text } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { sectionLabel } from '#tv/features/catalog/detail/section-label';
import { useClient, useNav } from '#tv/shared/navigation/router';

const FACE_W = 96;
const MOST_FACES = 18;
const FACES_IN_VIEW = 12;

/** The people of a title, each opening their titles: a headshot where there is
 * one, else a gradient by position with their initials. */
export function CastRow({ cast, crew }: Readonly<TitleCredits>) {
  const t = useT();
  const client = useClient();
  const nav = useNav();
  const faces = useMemo(() => billing(t, { cast, crew }, MOST_FACES), [t, cast, crew]);
  if (faces.length === 0) {
    return null;
  }
  return (
    <Box mt={32} gap={16}>
      <Text style={sectionLabel.label} color="text/55">
        {t('content.cast')}
      </Text>
      <Rail.Root inset={6} grow={FACES_IN_VIEW}>
        {faces.map(({ name, role, profileUrl }, at) => (
          <PersonCard
            key={name}
            name={name}
            role={role}
            photo={client.media.artwork.resolve(profileUrl, FACE_W)}
            gradient={AVATAR_GRADIENTS[at % AVATAR_GRADIENTS.length]}
            label={t('person.viewWorks', { name })}
            onPress={() => nav.go('person', { name })}
          />
        ))}
      </Rail.Root>
    </Box>
  );
}
