import { type BilledPerson, billing, type TitleCredits } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { FocusRing, gutter, Rail, styles } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { PAGE_ROOM, tilesAcross } from '#tv/features/catalog/home/shapes/tiles-across';
import { PersonFace, PersonStop, PersonWords } from './person-stop.component';
import { SectionHead } from './section-head.component';

const MOST = 24;
const { pitch: PITCH, width: WIDTH } = tilesAcross(PAGE_ROOM, 8);
const FACE = 136;
const WORDS_H = 88;
const INSET = gutter.tv - (WIDTH - FACE) / 2;

const s = styles({
  tile: { w: WIDTH, align: 'center' },
  face: { radius: 'circle' },
  words: { pt: 14, w: '100%', align: 'center' },
});

function Figure({ person }: Readonly<{ person: BilledPerson }>) {
  return (
    <PersonStop person={person} focusScale={1.05} style={s.tile}>
      <FocusRing style={s.face}>
        <PersonFace person={person} size={FACE} />
      </FocusRing>
      <PersonWords person={person} style={s.words} />
    </PersonStop>
  );
}

/** The people of a series in a row of round portraits, each leading to their other works. */
export function PeopleRow({ cast, crew }: Readonly<TitleCredits>) {
  const t = useT();
  const people = useMemo(() => billing(t, { cast, crew }, MOST), [t, cast, crew]);

  if (people.length === 0) {
    return null;
  }
  return (
    <>
      <SectionHead title={t('content.cast')} />
      <Rail.Root inset={INSET}>
        <Rail.List pitch={PITCH} height={FACE + WORDS_H}>
          {people.map((person) => (
            <Figure key={person.name} person={person} />
          ))}
        </Rail.List>
      </Rail.Root>
    </>
  );
}
