import { type BilledPerson, billing, type TitleCredits } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Button, growth, styles, useTextScale } from '@kromatv/ui/kit';
import { useState } from 'react';
import type { Room } from '#app/shared/layout/section-room';
import { PersonFace, PersonNames } from './person-face.component';
import { PersonTile } from './person-tile.component';
import { TitleSection } from './title-section.component';

const GAP = 12;
const FACE = { narrow: 44, wide: 56 } as const;
const SHOWN = { narrow: 8, wide: 12 } as const;
const LARGE_TEXT = 1.4;

const s = styles({
  lines: { row: true, wrap: true, mx: -GAP / 2, gapY: 14, '@lg': { gapY: 18 } },
  half: { w: '50%', px: GAP / 2 },
  quarter: { w: '25%', px: GAP / 2 },
  whole: { w: '100%', px: GAP / 2 },
  line: { row: true, align: 'center', gap: GAP },
  names: { flex: true, minW: 0 },
  all: { alignSelf: 'flex-start', mt: 20 },
});

function useCell({ wide }: Readonly<Room>) {
  const large = useTextScale(growth.body) >= LARGE_TEXT;
  if (large) {
    return s.whole;
  }
  return wide ? s.quarter : s.half;
}

function PersonLine({ person, face }: Readonly<{ person: BilledPerson; face: number }>) {
  return (
    <PersonTile person={person}>
      {(hovered) => (
        <Box style={s.line}>
          <PersonFace person={person} size={face} hovered={hovered} />
          <PersonNames person={person} align="start" style={s.names} />
        </Box>
      )}
    </PersonTile>
  );
}

function Cast({ people, room }: Readonly<{ people: readonly BilledPerson[]; room: Room }>) {
  const t = useT();
  const [all, setAll] = useState(false);
  const cell = useCell(room);
  const size = room.wide ? 'wide' : 'narrow';
  const shown = all ? people : people.slice(0, SHOWN[size]);

  return (
    <Box style={room.gutters}>
      <Box style={s.lines}>
        {shown.map((person) => (
          <Box key={person.name} style={cell}>
            <PersonLine person={person} face={FACE[size]} />
          </Box>
        ))}
      </Box>
      {shown.length < people.length ? (
        <Button
          variant="glass"
          size="sm"
          style={s.all}
          label={t('content.allPeople', { count: people.length })}
          onPress={() => setAll(true)}
        />
      ) : null}
    </Box>
  );
}

/** Who made a film and who plays in it, side by side with round portraits of one size, each leading
 *  to their other works. One under the other for a large text. */
export function CastFaces(credits: Readonly<TitleCredits>) {
  const t = useT();
  const people = billing(t, credits);
  if (people.length === 0) {
    return null;
  }
  return (
    <TitleSection title={t('content.cast')}>
      {(room) => <Cast people={people} room={room} />}
    </TitleSection>
  );
}
