import {
  ageRatingOf,
  entryMetadata,
  entryMetaLine,
  entryTitle,
  type HomeEntry,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, FocusColumn, gutter, Icon, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { TitleFacts } from '#tv/features/catalog/detail/title-facts.component';
import { TitleName } from '#tv/features/catalog/home/shapes/title-name.component';
import { LongText } from '#tv/features/catalog/long-text.component';
import { STAGE_H } from '#tv/shared/stage';

const UNDER_BAR = 196;
const PEEK = 48;
const LOGO = { width: 720, height: 200 } as const;
const FACT_GAP = 13;

const s = styles({
  opening: { minH: STAGE_H - UNDER_BAR - PEEK, justify: 'space-between', gap: 32, px: gutter.tv },
  words: { align: 'flex-start', gap: 20 },
  story: { maxW: 860, mb: 32 },
  further: { absolute: true, start: 0, end: 0, bottom: -PEEK + 6, align: 'center' },
});

interface TitleOpeningProps {
  entry: HomeEntry;
  /** What kind of title it is, over its name on the page its whole summary opens on. */
  kind: string;
  /** How sharp its picture is, on the line of its facts. */
  badge: string | null;
  actions: ReactNode;
  /** What stands at the foot of the first screen. */
  children?: ReactNode;
}

type WordsProps = Pick<TitleOpeningProps, 'entry' | 'kind' | 'badge'>;

function Words({ entry, kind, badge }: Readonly<WordsProps>) {
  const t = useT();
  const metadata = entryMetadata(entry);

  return (
    <Box style={s.words}>
      <TitleName entry={entry} variant="heroTv" {...LOGO} />
      <TitleFacts
        rating={metadata?.rating}
        ageRating={ageRatingOf(metadata)}
        meta={entryMetaLine(t, entry)}
        badge={badge}
        gap={FACT_GAP}
      />
      <FocusColumn style={s.story}>
        {metadata?.overview ? (
          <LongText kicker={kind} title={entryTitle(entry)}>
            {metadata.overview}
          </LongText>
        ) : null}
      </FocusColumn>
    </Box>
  );
}

/** The first screen of a title's page: its logo, what it is, its summary and what can be done with
 *  it, over its picture. */
export function TitleOpening({ actions, children, ...title }: Readonly<TitleOpeningProps>) {
  return (
    <Box style={s.opening}>
      <Box>
        <Words {...title} />
        {actions}
      </Box>
      {children}
      <Box style={s.further} aria-hidden>
        <Icon name="chevron-down" size={34} color="text/55" />
      </Box>
    </Box>
  );
}
