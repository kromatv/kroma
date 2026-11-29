import {
  Box,
  styles,
  Text,
  typeSpec as textRoles,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';

// Touch scrub bar: buffered + played fills, drag preview with a storyboard
// thumbnail + time bubble, drawn from the kit's seek-bar paints so it matches
// the TV seek bar.

import { type Chapter, currentChapter, seekBar } from '@kromatv/ui';
import { formatTimecode } from '@kromatv/ui/intl';

import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import { radius } from '#mobile/lib/theme';
import type { StoryboardTile } from './use-storyboard.hook';

const BAR_H = 6;
const THUMB_W = 148;
const KNOB = 14;
const KNOB_ACTIVE = 18;
const NO_CHAPTERS: readonly Chapter[] = [];

function ChapterTicks({
  chapters,
  durMs,
}: Readonly<{ chapters: readonly Chapter[]; durMs: number }>) {
  const s = useStyles(sDefinition);
  return (
    <>
      {chapters
        .filter((c) => c.startMs > 0 && c.startMs < durMs)
        .map((c) => (
          <Box key={c.startMs} style={[s.markerTick, { start: `${(c.startMs / durMs) * 100}%` }]} />
        ))}
    </>
  );
}

function TimeBubble({ title, sec }: Readonly<{ title: string | null | undefined; sec: number }>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={s.bubble}>
      {title ? (
        <Text numberOfLines={1} style={s.bubbleTitle}>
          {title}
        </Text>
      ) : null}
      <Text style={s.bubbleText}>{formatTimecode(sec)}</Text>
    </Box>
  );
}

export function ScrubBar({
  cur,
  dur,
  buffered,
  onSeek,
  onScrubStart,
  onScrubEnd,
  tileFor,
  chapters = NO_CHAPTERS,
  compact = false,
}: Readonly<{
  cur: number;
  dur: number;
  buffered: number;
  onSeek(abs: number): void;
  onScrubStart?(): void;
  onScrubEnd?(): void;
  tileFor?: (abs: number) => StoryboardTile | null;
  chapters?: readonly Chapter[];
  compact?: boolean;
}>) {
  const scope = useStyleScope();
  useThemeVersion();

  const s = useStyles(sDefinition);

  const [preview, setPreview] = useState<number | null>(null);
  const [width, setWidth] = useState(1);

  const toTime = (x: number) => Math.max(0, Math.min(dur, (x / width) * dur));

  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-5, 5],
    onBegin: (e) => {
      onScrubStart?.();
      setPreview(toTime(e.x));
    },
    onUpdate: (e) => setPreview(toTime(e.x)),
    onDeactivate: (e) => {
      onSeek(toTime(e.x));
      setPreview(null);
    },
    onFinalize: () => {
      setPreview(null);
      onScrubEnd?.();
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (e) => {
      if (!e.canceled) {
        onSeek(toTime(e.x));
      }
      setPreview(null);
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  const paint = seekBar(scope.theme);
  const shown = preview ?? cur;
  const playedFrac = dur > 0 ? Math.min(1, shown / dur) : 0;
  const bufFrac = dur > 0 ? Math.min(1, buffered / dur) : 0;
  const active = preview != null;
  const restingKnob = compact ? 10 : KNOB;
  const knob = active ? KNOB_ACTIVE : restingKnob;
  const tile = active && tileFor ? tileFor(shown) : null;
  const thumbH = tile ? Math.round((THUMB_W / tile.tileW) * tile.tileH) : 0;
  const scale = tile ? THUMB_W / tile.tileW : 1;
  const previewLeft = Math.max(THUMB_W / 2, Math.min(width - THUMB_W / 2, playedFrac * width));

  return (
    <GestureDetector gesture={gesture}>
      <Box
        dir="ltr"
        style={[s.touch, compact && s.compactTouch]}
        onLayout={(e) => {
          setWidth(e.nativeEvent.layout.width);
        }}
      >
        {active ? (
          <Box style={[s.previewBox, { start: previewLeft - THUMB_W / 2 }]}>
            {tile ? (
              <Box style={[s.thumb, { width: THUMB_W, height: thumbH }]}>
                <Image
                  source={{ uri: tile.sheet }}
                  contentFit="fill"
                  style={{
                    position: 'absolute',
                    start: -tile.x * scale,
                    top: -tile.y * scale,
                    width: tile.sheetW * scale,
                    height: tile.sheetH * scale,
                  }}
                />
              </Box>
            ) : null}
            <TimeBubble title={currentChapter(chapters, shown * 1000)?.title} sec={shown} />
          </Box>
        ) : null}
        <Box style={[s.track, compact && s.compactTrack, { backgroundColor: paint.track }]}>
          <Box
            style={[s.buffered, { backgroundColor: paint.buffered, width: `${bufFrac * 100}%` }]}
          />
          <LinearGradient
            colors={paint.played}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={[s.played, { width: `${playedFrac * 100}%` }]}
          />
          <ChapterTicks chapters={chapters} durMs={dur * 1000} />
        </Box>
        <Box
          style={[
            s.knob,
            {
              borderColor: paint.playheadHalo,
              width: knob,
              height: knob,
              borderRadius: knob / 2,
              start: playedFrac * width - knob / 2,
            },
          ]}
        />
      </Box>
    </GestureDetector>
  );
}

const sDefinition = styles({
  touch: { justify: 'center', h: 40 },
  compactTouch: { h: 28 },
  compactTrack: { h: 3 },
  track: { h: BAR_H, radius: BAR_H / 2, overflow: 'hidden' },
  buffered: { absolute: true, top: 0, bottom: 0, start: 0, radius: BAR_H / 2 },
  played: { absolute: true, top: 0, bottom: 0, start: 0, radius: BAR_H / 2 },
  markerTick: { absolute: true, top: 0, bottom: 0, w: 2.5, bg: 'bg/90' },
  // The border stands in for a box-shadow ring, which native cannot spread.
  knob: { absolute: true, bg: 'white', borderWidth: 3 },
  previewBox: { absolute: true, bottom: 38, align: 'center', gap: 6, w: THUMB_W },
  thumb: { bg: 'black', radius: radius.md, border: 'borderStrong', overflow: 'hidden' },
  bubble: { px: 12, py: 4, bg: 'black/80', radius: radius.md, align: 'center', maxW: '100%' },
  bubbleTitle: { color: 'text', fontSize: textRoles.overline.size, fontWeight: '600' },
  bubbleText: { color: 'text', fontSize: textRoles.overline.size, fontVariant: ['tabular-nums'] },
});
