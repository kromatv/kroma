import { Box, gutter, styles, Text, useFocusWithin } from '@kromatv/ui/kit';
import { Band } from './band.component';
import { BandArt } from './band-art.component';
import { BandPosters } from './band-posters.component';
import type { ShapeProps } from './shape-props';

const POSTERS = 7;

const s = styles({
  band: { h: 860, justify: 'flex-end', gap: 28, pb: 28, mt: 20, mb: 12, overflow: 'hidden' },
  words: { px: gutter.tv, maxW: 1080, gap: 12 },
  reason: { maxW: 820 },
});

/** A theme or a collection as a chapter of its own: its name across a picture from edge to edge, its titles at the foot. */
export function ChapterShape({ section, onHold }: Readonly<ShapeProps>) {
  const [first] = section.items;
  const { focused, onFocus, onBlur } = useFocusWithin();

  return (
    <Band style={s.band}>
      {first ? <BandArt entry={first} plays={focused} /> : null}
      <Box style={s.words}>
        <Text variant="heroTv" lines={2} accessibilityRole="header">
          {section.title}
        </Text>
        {section.reason ? (
          <Text variant="bodyTv" color="text/82" lines={3} style={s.reason}>
            {section.reason}
          </Text>
        ) : null}
      </Box>
      <BandPosters
        section={section}
        onHold={onHold}
        count={POSTERS}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    </Band>
  );
}
