import { type BilledPerson, billing, type TitleCredits } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { styles } from '@kromatv/ui/kit';
import { ShapeRail } from '../home/shapes/shape-rail.component';
import { PersonFace, PersonNames } from './person-face.component';
import { PersonTile } from './person-tile.component';
import { TitleSection } from './title-section.component';

const GAP = 14;
const WIDTH = { narrow: 84, wide: 112 } as const;

const s = styles({ names: { mt: 10 } });

function Figure({ person, width }: Readonly<{ person: BilledPerson; width: number }>) {
  return (
    <PersonTile person={person} style={{ width }}>
      {(hovered) => (
        <>
          <PersonFace person={person} size={width} hovered={hovered} />
          <PersonNames person={person} align="center" style={s.names} />
        </>
      )}
    </PersonTile>
  );
}

/** The people of a series in a row of round portraits, each leading to their other works. */
export function PeopleRail(credits: Readonly<TitleCredits>) {
  const t = useT();
  const people = billing(t, credits);
  if (people.length === 0) {
    return null;
  }
  return (
    <TitleSection title={t('content.cast')}>
      {({ wide, across }) => {
        const width = wide ? WIDTH.wide : WIDTH.narrow;
        return (
          <ShapeRail
            data={people}
            tileWidth={width}
            gap={GAP}
            edges={across}
            renderItem={(person) => <Figure person={person} width={width} />}
          />
        );
      }}
    </TitleSection>
  );
}
