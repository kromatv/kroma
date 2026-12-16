import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { type GestureResponderEvent, PanResponder, type PointerEvent, View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { useDragTrack } from '#ui/components/organisms/player/hooks/use-drag-track.hook';
import { clamp01 } from '#ui/components/organisms/player/lib/fmt';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import { currentChapterIndex } from '#ui/components/organisms/player/lib/chapters';
import { msAtOffset, offsetAt, SEGMENT_GAP } from '#ui/components/organisms/player/lib/seek-track';
import type { Chapter } from '#ui/components/organisms/player/types';
import {
  resolveStyles,
  type StyleScope,
  sharedStyle,
  style,
  styles,
  sv,
  themed,
  useStyleScope,
  useSv,
} from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { suppressSelection } from '#ui/lib/pointer/drag-select';
import { useFocusWithin } from '#ui/lib/focus/focus-within.hook';
import { usePointerDriving } from '#ui/lib/input/input-source';
import { useT } from '#ui/services/i18n';
import type { StoryboardTile } from '#ui/services/storyboard.hook';
import { seekBarPaint } from '../../lib/style';
import { SeekBarLabels } from './seek-bar-labels.component';
import { SeekPreview } from './seek-preview.component';
import { SeekSegment } from './seek-segment.component';

const seekTrack = sv({ base: { _focus: { ring: 'focusWash' } } });

export interface SeekBarProps {
  cur: number;
  dur: number;
  /** How far ahead the backend holds, in absolute seconds. `null` when it has
   *  none to report, and then the track carries no buffered fill at all. */
  bufEnd: number | null;
  seekPreview: number | null;
  /** Empty = one continuous segment over the whole runtime. */
  chapters: Chapter[];
  tileAt: (sec: number) => StoryboardTile | null;
  elapsed: string;
  chapterLabel?: string;
  /** Pressing the chapter's name above the bar opens the chapter list. */
  onChapters?: () => void;
  total: string;
  endsAt: string;
  scale?: number;
  /** `none` draws the track alone, for a host that prints the times beside it. Default `above`. */
  labels?: 'above' | 'none';
  onScrub: (sec: number) => void;
  onScrubCommit: () => void;
  /** OK on the focused bar. */
  onActivate: () => void;
  /** Left or Right on the focused bar: a step back or forward through the film. */
  onNudge: (dir: -1 | 1) => void;
  onFocus: () => void;
  onBlur: () => void;
}

function isMarked(seg: Chapter): boolean {
  return seg.kind === 'intro' || seg.kind === 'credits';
}

function segmentAt(segs: readonly Chapter[], sec: number | null): number {
  return sec == null ? -1 : currentChapterIndex(segs, sec * 1000);
}

function nameAt(chapters: readonly Chapter[], at: number): string {
  return chapters[at]?.title ?? '';
}

export function SeekBar({
  cur,
  dur,
  bufEnd,
  seekPreview,
  chapters,
  tileAt,
  elapsed,
  chapterLabel,
  onChapters,
  total,
  endsAt,
  scale = 1,
  labels = 'above',
  onScrub,
  onScrubCommit,
  onActivate,
  onNudge,
  onFocus,
  onBlur,
}: Readonly<SeekBarProps>) {
  const seekTrackScoped = useSv(seekTrack);

  const scope = useStyleScope();

  const s = useStyles(sDefinition);

  const t = useT();
  const within = useFocusWithin(onFocus, onBlur);
  const px = scaler(scale);
  // Built per scale, not per tick: this bar re-renders ~4 Hz and is not memoized,
  // so a fresh array would miss the style cache four times a second.
  const sized = scaled(scale, scope);
  // The track measures itself rather than reading a DOM rect, so the same drag
  // maths runs on a TV; PanResponder is the one gesture API both renderers have.
  const track = useDragTrack();
  const { ref: trackRef, onLayout: onTrackLayout } = track;
  const trackWidth = track.width;
  const dragging = useRef(false);
  const [hoverSec, setHoverSec] = useState<number | null>(null);
  const pointerDriving = usePointerDriving();

  const shown = seekPreview ?? cur;

  // The segments are the track's coordinate system (see lib/seek-track), so
  // everything below is measured against them rather than against `cur / dur`.
  const segs =
    chapters.length > 0
      ? chapters
      : [{ startMs: 0, endMs: dur * 1000, title: '', kind: 'chapter' as const }];

  const secAtOffset = (offset: number | null): number | null => {
    if (offset == null || dur <= 0 || track.width <= 0) {
      return null;
    }
    return msAtOffset(Math.max(0, Math.min(track.width, offset)), segs, track.width) / 1000;
  };
  const secAt = (locationX: number): number | null => secAtOffset(track.offsetOf(locationX));

  const hover = (e: PointerEvent) => {
    if (dragging.current) {
      return;
    }
    setHoverSec(secAtOffset(track.offsetAtClient(e.nativeEvent.clientX)));
  };
  const leave = () => {
    if (!dragging.current) {
      setHoverSec(null);
    }
  };

  const endSelectionBlock = useRef(NOOP);
  // A drag cut short by an unmount (chrome auto-hide, route change) would
  // otherwise leave the document unselectable for the rest of the session.
  useEffect(() => () => endSelectionBlock.current(), []);

  const grabScrub = useEffectEvent((locationX: number) => {
    endSelectionBlock.current = suppressSelection();
    track.measure();
    const sec = secAt(locationX);
    if (sec == null) {
      return;
    }
    dragging.current = true;
    onScrub(sec);
    setHoverSec(sec);
  });
  const moveScrub = useEffectEvent((locationX: number) => {
    if (!dragging.current) {
      return;
    }
    const sec = secAt(locationX);
    if (sec == null) {
      return;
    }
    onScrub(sec);
    setHoverSec(sec);
  });
  const releaseScrub = useEffectEvent(() => {
    endSelectionBlock.current();
    endSelectionBlock.current = NOOP;
    if (!dragging.current) {
      return;
    }
    dragging.current = false;
    setHoverSec(null);
    onScrubCommit();
  });
  const cancelScrub = useEffectEvent(() => {
    endSelectionBlock.current();
    endSelectionBlock.current = NOOP;
    dragging.current = false;
    setHoverSec(null);
  });

  // Built once: the handlers are effect events, so the one responder always
  // sees the current track and callbacks without ever being recreated.
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e: GestureResponderEvent) => grabScrub(e.nativeEvent.locationX),
      onPanResponderMove: (e: GestureResponderEvent) => moveScrub(e.nativeEvent.locationX),
      onPanResponderRelease: () => releaseScrub(),
      onPanResponderTerminate: () => cancelScrub(),
    }),
  );

  const shownMs = shown * 1000;
  const bufMs = bufEnd == null ? null : bufEnd * 1000;
  const playheadX = offsetAt(shownMs, segs, trackWidth);

  let previewSec: number | null = null;
  if (hoverSec != null) {
    previewSec = hoverSec;
  } else if (within.focused && !pointerDriving()) {
    previewSec = shown;
  }
  const activeSeg = segmentAt(segs, previewSec);

  return (
    <Box mb={labels === 'above' ? px(20) : 0} dir="ltr">
      {labels === 'above' ? (
        <SeekBarLabels
          elapsed={elapsed}
          total={total}
          endsAt={endsAt}
          chapterLabel={chapterLabel}
          onChapters={onChapters}
          scale={scale}
        />
      ) : null}

      {/* track */}
      <Focusable
        ring={false}
        // oxlint-disable-next-line jsx-a11y/aria-role -- React Native's vocabulary, not ARIA's - react-native-web renders `adjustable` as the ARIA `slider`.
        role="adjustable"
        label={t('player.seekBar')}
        value={{ min: 0, max: Math.round(dur), now: Math.round(shown), text: elapsed }}
        onPress={onActivate}
        onFocus={within.onFocus}
        onBlur={within.onBlur}
        onKey={(direction) => {
          if (direction !== 'left' && direction !== 'right') {
            return false;
          }
          onNudge(direction === 'left' ? -1 : 1);
          return true;
        }}
        style={[
          s.bar,
          { gap: px(4), height: px(18), paddingHorizontal: px(2) },
          seekTrackScoped(undefined, { focus: within.focused }).root,
        ]}
      >
        {/* The varying offset rides the transform via `style`, never a shorthand
            prop: a shorthand mints a permanent sharedBoxStyle entry per pixel. */}
        {previewSec != null ? (
          <SeekPreview
            sec={previewSec}
            name={nameAt(chapters, activeSeg)}
            centre={offsetAt(previewSec * 1000, segs, trackWidth)}
            trackWidth={trackWidth}
            tileAt={tileAt}
            scale={scale}
          />
        ) : null}

        {/* segmented track */}
        <View
          {...pan.panHandlers}
          onPointerEnter={track.measure}
          onPointerMove={hover}
          onPointerLeave={leave}
          style={s.hit}
        >
          <View ref={trackRef} onLayout={onTrackLayout} style={[sized.track, s.inert]}>
            {segs.map((seg, at) => {
              const span = Math.max(1, seg.endMs - seg.startMs);
              return (
                <SeekSegment
                  key={seg.startMs}
                  span={span}
                  played={clamp01((shownMs - seg.startMs) / span)}
                  buffed={bufMs == null ? null : clamp01((bufMs - seg.startMs) / span)}
                  marked={isMarked(seg)}
                  grown={at === activeSeg}
                  scale={scale}
                />
              );
            })}

            {/* The offset is folded into the transform so a tick only moves a
              composited layer. */}
            <Box
              absolute
              top="50%"
              start={0}
              w={px(16)}
              h={px(16)}
              radius="circle"
              bg="white"
              style={[
                s.inert,
                playheadRing(scope.theme),
                {
                  transform: [{ translateX: playheadX - px(16) / 2 }, { translateY: -px(16) / 2 }],
                },
              ]}
            />
          </View>
        </View>
      </Focusable>
    </Box>
  );
}

const TRACK_HEIGHT = 6;
const HIT_PAD = 14;

const playheadRing = themed((theme) =>
  style({ boxShadow: `0 0 0 4px ${seekBarPaint(theme).playheadHalo}` }),
);

const sDefinition = styles({
  track: { position: 'relative', row: true, align: 'center', gap: SEGMENT_GAP },
  inert: { pointerEvents: 'none' },
  bar: { row: true, align: 'center', radius: 'pill' },
  hit: { flex: true, py: HIT_PAD, my: -HIT_PAD },
});

function scaled(scale: number, scope: StyleScope) {
  const px = scaler(scale);
  return {
    track: [
      resolveStyles(sDefinition, scope).track,
      sharedStyle(`seek:track:${scale}`, { height: px(TRACK_HEIGHT) }, scope),
    ],
  };
}

const NOOP = () => {};
