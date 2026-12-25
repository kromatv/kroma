import type { CastMember } from '@kromatv/client/media';
import { personSegment, sizedImageUrl } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Focusable, FocusRing, styles, Text } from '@kromatv/ui/kit';
import { CastInitials } from '#web/features/catalog/detail/rails/cast-initials.component';
import { imageUrl } from '#web/shared/lib/connection/api';
import { Image } from '#web/shared/ui';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

const WIDTH = 112;

const s = styles({
  tile: { shrink: 0, align: 'center', w: 96, '@md': { w: WIDTH } },
  name: { 'group:hover': { color: 'accent' }, 'group:focus': { color: 'accent' } },
  avatar: { w: '100%', aspectRatio: 1, radius: 'circle', mb: 11 },
});

type Person = Readonly<{ person: CastMember }>;

function Portrait({ person }: Person) {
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

function CastWords({ person }: Person) {
  return (
    <>
      <Text variant="label" textAlign="center" lines={2} style={s.name}>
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
      style={s.tile}
      focusScale={1.06}
      label={t('person.viewWorks', { name: person.name })}
      asChild
    >
      <RouteLink to="/people/$person" params={{ person: personSegment(person) }}>
        <Portrait person={person} />
        <CastWords person={person} />
      </RouteLink>
    </Focusable>
  );
}
