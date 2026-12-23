import { View, type ViewProps } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import type { DragTrack } from '#ui/components/organisms/player/hooks/use-drag-track.hook';
import { scaler } from '#ui/components/organisms/player/lib/metrics';
import {
  offsetAt,
  SEGMENT_GAP,
  shareBefore,
  spanOf,
} from '#ui/components/organisms/player/lib/seek-track';
import { seekBarPaint } from '#ui/components/organisms/player/lib/style';
import type { Chapter } from '#ui/components/organisms/player/types';
import { sharedStyle, style, styles, themed, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { SeekSegment } from './seek-segment.component';

const TRACK_HEIGHT = 6;
const PLAYHEAD = 16;
const HIT_PAD = 14;

const playheadRing = themed((theme) =>
  style({ boxShadow: `0 0 0 4px ${seekBarPaint(theme).playheadHalo}` }),
);

const sDefinition = styles({
  hit: { flex: true, py: HIT_PAD, my: -HIT_PAD },
  track: { position: 'relative', row: true, align: 'center', gap: SEGMENT_GAP },
  inert: { pointerEvents: 'none' },
});

const isMarked = ({ kind }: Chapter) => kind === 'intro' || kind === 'credits';

interface SeekTrackProps {
  track: DragTrack;
  /** What a finger and a cursor do to the track. */
  handlers: ViewProps;
  segs: readonly Chapter[];
  /** The segment drawn thicker, -1 for none. */
  active: number;
  shown: number;
  bufEnd: number | null;
  scale: number;
}

/** The segments and the playhead, laid out in the one coordinate system the
 * pointer is read in (see lib/seek-track). */
export function SeekTrack(props: Readonly<SeekTrackProps>) {
  const { segs, active, shown, bufEnd, scale } = props;
  const { ref, onLayout, width } = props.track;
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const px = scaler(scale);
  const thickness = sharedStyle(`seek:track:${scale}`, { height: px(TRACK_HEIGHT) }, scope);
  return (
    <View {...props.handlers} style={s.hit}>
      <View ref={ref} onLayout={onLayout} style={[s.track, thickness, s.inert]}>
        {segs.map((seg, at) => (
          <SeekSegment
            key={seg.startMs}
            span={spanOf(seg)}
            played={shareBefore(shown * 1000, seg)}
            buffed={bufEnd == null ? null : shareBefore(bufEnd * 1000, seg)}
            marked={isMarked(seg)}
            grown={at === active}
            scale={scale}
          />
        ))}
        <Playhead x={offsetAt(shown * 1000, segs, width)} size={px(PLAYHEAD)} />
      </View>
    </View>
  );
}

// The offset rides the transform through `style`: a tick then only moves a
// composited layer, and mints no shared style per pixel.
function Playhead({ x, size }: Readonly<{ x: number; size: number }>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const centred = [{ translateX: x - size / 2 }, { translateY: -size / 2 }];
  return (
    <Box
      absolute
      top="50%"
      start={0}
      w={size}
      h={size}
      radius="circle"
      bg="white"
      style={[s.inert, playheadRing(scope.theme), { transform: centred }]}
    />
  );
}
