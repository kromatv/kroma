import type { KromaClient } from '@kromatv/client';
import type { CrewMember } from '@kromatv/client/media';
import { alsoDirected, entryId, entryPoster } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Focusable, gutter, PosterCard, Rail, styles, Text } from '@kromatv/ui/kit';
import { useHomeTile } from '#tv/features/catalog/home/use-home-tile.hook';
import { PAGE_ROOM, postersAcross } from '#tv/features/catalog/home/shapes/tiles-across';
import { SECTION_LEAD } from '#tv/features/catalog/screen-style';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';
import { useClient, useNav } from '#tv/shared/navigation/router';
import { useAnswer } from '#tv/shared/use-answer.hook';
import { PersonFace } from './person-stop.component';

const FACE = 104;
const EDGE = 12;
const POSTER = postersAcross(PAGE_ROOM, 7);

const s = styles({
  works: { gap: 28, pt: SECTION_LEAD },
  line: { row: true, ps: gutter.tv - EDGE },
  who: { row: true, align: 'center', gap: 20, p: EDGE, pe: 40, radius: 'pill' },
  words: { gap: 2 },
});

function Director({ director }: Readonly<{ director: CrewMember }>) {
  const t = useT();
  const { go } = useNav();
  const { name } = director;

  return (
    <Box style={s.line}>
      <Focusable
        label={`${t('content.alsoDirectedBy')} ${name}`}
        onPress={() => go('person', { name })}
        focusScale={1}
        style={s.who}
      >
        <PersonFace person={director} size={FACE} />
        <Box style={s.words}>
          <Text variant="labelTv" color="textMuted" lines={1}>
            {t('content.alsoDirectedBy')}
          </Text>
          <Text variant="titleTv" lines={1} accessibilityRole="header">
            {name}
          </Text>
        </Box>
      </Focusable>
    </Box>
  );
}

const readWorks = (client: KromaClient, name: string) => client.media.people(name);

interface SameHandProps {
  director: CrewMember;
  /** The title whose page this is, left out of its director's others. */
  except: string;
  onHold: (title: HeldTitle) => void;
}

/** What else on the server the director of a film made, under their portrait. Nothing until the
 *  server names one. */
export function SameHand({ director, except, onHold }: Readonly<SameHandProps>) {
  const client = useClient();
  const tileOf = useHomeTile(onHold);
  const { value } = useAnswer(readWorks, director.name);
  const works = alsoDirected(value?.results ?? [], director, except);

  if (works.length === 0) {
    return null;
  }
  return (
    <Box style={s.works}>
      <Director director={director} />
      <Rail.Root inset={gutter.tv}>
        <Rail.List pitch={POSTER.pitch} height={POSTER.height}>
          {works.map((entry) => (
            <PosterCard
              key={entryId(entry)}
              {...tileOf(entry)}
              art={entryPoster(client, entry, POSTER.width)}
              caption="fallback"
            />
          ))}
        </Rail.List>
      </Rail.Root>
    </Box>
  );
}
