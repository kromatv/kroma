import { type Chapter, currentChapter } from '@kromatv/ui';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import { useState } from 'react';
import { GestureDetector } from 'react-native-gesture-handler';
import { previewStart, shareOf } from './scrub-geometry';
import { ScrubPreview } from './scrub-preview.component';
import { ScrubTrack, useSeekPaint } from './scrub-track.component';
import type { StoryboardTile } from './storyboard-tile';
import { type Scrubbing, useScrubGesture } from './use-scrub-gesture.hook';

const KNOB = 14;
const SLIM_KNOB = 10;
const HELD_KNOB = 18;
const NO_CHAPTERS: readonly Chapter[] = [];

function Knob({ size, at }: Readonly<{ size: number; at: number }>) {
  const s = useStyles(definition);
  const { playheadHalo } = useSeekPaint();
  const place = { width: size, height: size, borderRadius: size / 2, start: at - size / 2 };
  return <Box style={[s.knob, { borderColor: playheadHalo }, place]} />;
}

/** The scrub bar of a phone player, painted like the television's. `tileFor`
 * gives the picture of the moment a finger drags over. */
export function ScrubBar({
  cur,
  dur,
  buffered,
  tileFor,
  chapters = NO_CHAPTERS,
  compact = false,
  ...scrubbing
}: Readonly<
  Scrubbing & {
    cur: number;
    dur: number;
    buffered: number;
    tileFor?: (abs: number) => StoryboardTile | null;
    chapters?: readonly Chapter[];
    compact?: boolean;
  }
>) {
  const s = useStyles(definition);
  const [width, setWidth] = useState(1);
  const { preview, gesture } = useScrubGesture({ width, dur }, scrubbing);
  const played = shareOf(preview ?? cur, dur);
  const knob = compact ? SLIM_KNOB : KNOB;
  return (
    <GestureDetector gesture={gesture}>
      <Box
        dir="ltr"
        style={[s.touch, compact && s.slimTouch]}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      >
        {preview === null ? null : (
          <ScrubPreview
            sec={preview}
            start={previewStart(played, width)}
            chapter={currentChapter(chapters, preview * 1000)?.title}
            tile={tileFor?.(preview)}
          />
        )}
        <ScrubTrack
          played={played}
          loaded={shareOf(buffered, dur)}
          chapters={chapters}
          durMs={dur * 1000}
          slim={compact}
        />
        <Knob size={preview === null ? knob : HELD_KNOB} at={played * width} />
      </Box>
    </GestureDetector>
  );
}

const definition = styles({
  touch: { justify: 'center', h: 40 },
  slimTouch: { h: 28 },
  // The border stands in for a box-shadow ring, which native cannot spread.
  knob: { absolute: true, bg: 'white', borderWidth: 3 },
});
