import { type BilledPerson, billing, type TitleCredits } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, FocusColumn, FocusRegion, gutter, styles } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { SECTION_LEAD } from '#tv/features/catalog/screen-style';
import { PersonFace, PersonStop, PersonWords } from './person-stop.component';
import { SectionHead } from './section-head.component';

const MOST = 12;
const ACROSS = 4;
const FACE = 64;
const EDGE = 10;

const s = styles({
  section: { pt: SECTION_LEAD },
  lines: { gap: 4, px: gutter.tv - EDGE },
  row: { row: true, gap: 8 },
  cell: { flex: true, minW: 0 },
  line: { row: true, align: 'center', gap: 16, p: EDGE, radius: 'xl' },
  names: { flex: true, minW: 0 },
});

const rowsOf = (people: readonly BilledPerson[]) =>
  Array.from({ length: Math.ceil(people.length / ACROSS) }, (_, row) =>
    people.slice(row * ACROSS, (row + 1) * ACROSS),
  );

function PeopleLine({ people }: Readonly<{ people: readonly BilledPerson[] }>) {
  const free = Array.from({ length: ACROSS - people.length }, (_, at) => `free-${at}`);
  return (
    <FocusRegion style={s.row}>
      {people.map((person) => (
        <Box key={person.name} style={s.cell}>
          <PersonStop person={person} focusScale={1} style={s.line}>
            <PersonFace person={person} size={FACE} />
            <PersonWords person={person} style={s.names} />
          </PersonStop>
        </Box>
      ))}
      {free.map((key) => (
        <Box key={key} style={s.cell} />
      ))}
    </FocusRegion>
  );
}

/** Who made a film and who plays in it, four to a line beside a small round portrait. */
export function PeopleGrid({ cast, crew }: Readonly<TitleCredits>) {
  const t = useT();
  const people = useMemo(() => billing(t, { cast, crew }, MOST), [t, cast, crew]);

  if (people.length === 0) {
    return null;
  }
  return (
    <Box style={s.section}>
      <SectionHead title={t('content.cast')} />
      <FocusColumn style={s.lines} grid>
        {rowsOf(people).map((row) => (
          <PeopleLine key={row[0]?.name} people={row} />
        ))}
      </FocusColumn>
    </Box>
  );
}
