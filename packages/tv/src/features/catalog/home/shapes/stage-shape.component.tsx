import { entryId, entryMetadata, synopsisLead } from '@kromatv/core';
import { Box, FadeThrough, gutter, styles, Text, useSettledValue } from '@kromatv/ui/kit';
import { useState } from 'react';
import { Band } from './band.component';
import { BandArt } from './band-art.component';
import { BandPosters } from './band-posters.component';
import { EntryLine } from './entry-line.component';
import { Reason } from './reason.component';
import type { SectionTitle, ShapeProps } from './shape-props';
import { TitleName } from './title-name.component';

const POSTERS = 9;
const SETTLE_MS = 260;
const STORY = 170;
const LOGO = { width: 560, height: 150 } as const;

const s = styles({
  band: { h: 840, justify: 'space-between', pt: 18, pb: 24, mt: 20, mb: 12, overflow: 'hidden' },
  heading: { px: gutter.tv },
  foot: { gap: 22 },
  words: { px: gutter.tv, maxW: 940, gap: 14, align: 'flex-start' },
});

interface StageWordsProps {
  entry: SectionTitle;
  note: string | undefined;
}

function StageWords({ entry, note }: Readonly<StageWordsProps>) {
  const story = synopsisLead(entryMetadata(entry)?.overview, STORY);

  return (
    <Box style={s.words}>
      <TitleName entry={entry} variant="bannerTv" {...LOGO} />
      <EntryLine entry={entry} />
      {note ? <Reason note={note} /> : null}
      {story ? (
        <Text variant="captionTv" color="text/82" lines={2}>
          {story}
        </Text>
      ) : null}
    </Box>
  );
}

/** What was picked for the viewer: the title under the focus takes the whole page, with why it is there. */
export function StageShape({ section, onHold }: Readonly<ShapeProps>) {
  const [at, setAt] = useState(0);
  const settled = Math.min(useSettledValue(at, SETTLE_MS), section.items.length - 1);
  const entry = section.items[settled];

  return (
    <Band style={s.band}>
      {entry ? <BandArt entry={entry} /> : null}
      <Text variant="subheadingTv" accessibilityRole="header" style={s.heading}>
        {section.title}
      </Text>
      <Box style={s.foot}>
        <FadeThrough value={settled}>
          {(index) => {
            const said = section.items[index];
            return said ? <StageWords entry={said} note={section.notes[entryId(said)]} /> : null;
          }}
        </FadeThrough>
        <BandPosters section={section} onHold={onHold} count={POSTERS} onReach={setAt} />
      </Box>
    </Band>
  );
}
