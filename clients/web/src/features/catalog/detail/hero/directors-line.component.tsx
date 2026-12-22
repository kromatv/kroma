import type { CrewMember } from '@kromatv/client/media';
import { personSegment } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { styles, Text, useStyles } from '@kromatv/ui/kit';
import { Link } from '@tanstack/react-router';
import { useFocusRing } from '#web/shared/lib/style/use-focus-ring.hook';

const sDefinition = styles({
  link: { color: 'inherit', textDecorationLine: 'underline', textUnderlineOffset: 2, radius: 'xs' },
  bold: { fontWeight: '600' },
});

function DirectorLink({ person }: Readonly<{ person: CrewMember }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const focus = useFocusRing(s.link);
  return (
    <Link
      to="/people/$person"
      params={{ person: personSegment(person) }}
      aria-label={t('person.viewWorks', { name: person.name })}
      className={focus.className}
      {...focus.bind}
    >
      {person.name}
    </Link>
  );
}

/** Who directed the title, each name leading to their other works. */
export function DirectorsLine({ directors }: Readonly<{ directors: readonly CrewMember[] }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  if (directors.length === 0) {
    return null;
  }
  return (
    <Text variant="meta" color="white/72" mb={12} onArt>
      <Text variant="meta" color="white/86" style={s.bold}>
        {t('content.directedBy')}
      </Text>{' '}
      {directors.map((person, at) => (
        <span key={personSegment(person)}>
          {at > 0 ? ', ' : ''}
          <DirectorLink person={person} />
        </span>
      ))}
    </Text>
  );
}
