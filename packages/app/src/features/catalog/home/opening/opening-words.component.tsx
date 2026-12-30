import type { HomeEntry } from '@kromatv/core';
import { Box, Icon, Slideshow, styles, Text, type TextProps } from '@kromatv/ui/kit';
import { EntryFacts } from '../entry-facts.component';
import { TitleName } from '../title-name.component';

const LOGO = {
  narrow: { width: 280, height: 76 },
  wide: { width: 440, height: 108 },
} as const;
const SPEED = { reason: 1.16, name: 1.42, facts: 1.7 } as const;

const s = styles({
  reason: { row: true, align: 'center', gap: 8, mb: 12 },
  words: { shrink: 1 },
  facts: { mt: 14 },
});

function Reason({ note }: Readonly<{ note: string }>) {
  return (
    <Box style={s.reason}>
      <Icon name="sparkles" size={18} color="accentText" />
      <Text variant="label" lines={2} onArt style={s.words}>
        {note}
      </Text>
    </Box>
  );
}

interface OpeningWordsProps {
  entry: HomeEntry;
  note: string | undefined;
  size: keyof typeof LOGO;
  level?: TextProps['level'];
}

/** Why the title is there, its name and its facts, each faster than the one over it. */
export function OpeningWords({ entry, note, size, level }: Readonly<OpeningWordsProps>) {
  return (
    <>
      {note ? (
        <Slideshow.Drift speed={SPEED.reason}>
          <Reason note={note} />
        </Slideshow.Drift>
      ) : null}
      <Slideshow.Drift speed={SPEED.name}>
        <TitleName entry={entry} variant="hero" level={level} tone="page" {...LOGO[size]} />
      </Slideshow.Drift>
      <Slideshow.Drift speed={SPEED.facts}>
        <Box style={s.facts}>
          <EntryFacts entry={entry} tone="page" />
        </Box>
      </Slideshow.Drift>
    </>
  );
}
