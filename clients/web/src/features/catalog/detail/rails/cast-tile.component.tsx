import type { CastMember } from '@kromatv/client/media';
import { personSegment, sizedImageUrl } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Focusable, FocusRing, styles, sv, Text, useStyles } from '@kromatv/ui/kit';
import { CastInitials } from '#web/features/catalog/detail/rails/cast-initials.component';
import { imageUrl } from '#web/shared/lib/connection/api';
import { Image } from '#web/shared/ui';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

const WIDTH = 112;

const sDefinition = styles({
  avatar: { w: '100%', aspectRatio: 1, radius: 'circle', mb: 11 },
});

const castTile = sv({ base: { shrink: 0, align: 'center', w: { base: 96, md: WIDTH } } });

type Person = Readonly<{ person: CastMember }>;

function Portrait({ person }: Person) {
  const s = useStyles(sDefinition);
  const face = <CastInitials name={person.name} />;
  return (
    <FocusRing asChild>
      <Image
        style={s.avatar}
        src={sizedImageUrl(imageUrl(person.profileUrl), WIDTH)}
        alt={person.name}
        placeholder={face}
        fallback={face}
      />
    </FocusRing>
  );
}

function CastWords({ person, lit }: Person & Readonly<{ lit: boolean }>) {
  return (
    <>
      <Text variant="label" color={lit ? 'accent' : 'text'} textAlign="center" lines={2}>
        {person.name}
      </Text>
      {person.character ? (
        <Text variant="meta" color="white/45" textAlign="center" lines={1}>
          {person.character}
        </Text>
      ) : null}
    </>
  );
}

/** One person of the cast: their portrait, their name and who they play. */
export function CastTile({ person }: Person) {
  const t = useT();
  return (
    <Focusable
      sv={castTile}
      focusScale={1.06}
      label={t('person.viewWorks', { name: person.name })}
      asChild
    >
      {({ hovered, focused }) => (
        <RouteLink to="/people/$person" params={{ person: personSegment(person) }}>
          <Portrait person={person} />
          <CastWords person={person} lit={hovered || focused} />
        </RouteLink>
      )}
    </Focusable>
  );
}
