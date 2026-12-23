import { View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import {
  type DragTrack,
  useDragTrack,
} from '#ui/components/organisms/player/hooks/use-drag-track.hook';
import { clamp01, sliderToVolume, volumeToSlider } from '#ui/components/organisms/player/lib/fmt';
import { CONTROL_SIZE, type Px, VOLUME_RAIL } from '#ui/components/organisms/player/lib/metrics';
import { type StyleScope, sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { a11yValue } from '#ui/lib/a11y/a11y';
import { NO_OUTLINE } from '#ui/lib/field/field-shell';
import { GESTURE_SURFACE } from '#ui/lib/pointer/gesture-surface';
import { useTrackGesture } from '../track-gesture.hook';

const sDefinition = styles({ inert: { pointerEvents: 'none' } });

function railBox(px: Px, scope: StyleScope) {
  const [height, width, paddingEnd] = [px(CONTROL_SIZE.volume), px(VOLUME_RAIL), px(20)];
  const key = `volume:rail:${height}:${width}:${paddingEnd}`;
  return sharedStyle(key, { height, width, justifyContent: 'center', paddingEnd }, scope);
}

interface VolumeRailProps {
  /** What is heard, from 0 to `max`: 0 while the sound is muted. */
  level: number;
  max: number;
  px: Px;
  label: string;
  onVolume: (volume: number) => void;
}

/** The level as a rail a finger or a mouse drags along. Measured on the rail and
 * not on the padded box that takes the gesture: they share a left edge only. */
export function VolumeRail({ level, max, px, label, onVolume }: Readonly<VolumeRailProps>) {
  const scope = useStyleScope();
  const track = useDragTrack();
  const percent = Math.round(level * 100);
  const setAt = (offset: number | null) => {
    if (offset != null && track.width > 0) {
      onVolume(sliderToVolume(clamp01(offset / track.width), max));
    }
  };
  const pan = useTrackGesture(track, { onGrab: setAt, onMove: setAt });
  return (
    <View
      {...pan}
      {...GESTURE_SURFACE}
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      {...a11yValue({ min: 0, max: Math.round(max * 100), now: percent, text: `${percent}%` })}
      style={[railBox(px, scope), NO_OUTLINE]}
    >
      <RailLevel track={track} position={volumeToSlider(level, max)} max={max} px={px} />
    </View>
  );
}

const pct = (share: number): `${number}%` => `${share * 100}%`;

const centred = (size: number) => [{ translateX: -size / 2 }, { translateY: -size / 2 }];

interface RailLevelProps extends Pick<VolumeRailProps, 'max' | 'px'> {
  track: DragTrack;
  position: number;
}

// Whatever varies with the level goes through `style`: `w` and `start` would
// mint a shared style per level.
function RailLevel({ track, position, max, px }: Readonly<RailLevelProps>) {
  const { ref, onLayout } = track;
  const s = useStyles(sDefinition);
  const thumb = px(13);
  const fill = { width: pct(position) };
  return (
    <Box
      ref={ref}
      onLayout={onLayout}
      style={s.inert}
      h={px(6)}
      w="100%"
      radius="pill"
      bg="white/22"
    >
      <Box absolute top={0} bottom={0} start={0} radius="pill" bg="accent" style={fill} />
      {max > 1 ? <BoostZone position={position} unity={1 / max} px={px} /> : null}
      <Box
        absolute
        top="50%"
        w={thumb}
        h={thumb}
        radius="pill"
        bg="white"
        style={{ start: pct(position), transform: centred(thumb) }}
      />
    </Box>
  );
}

// The part of the rail past 100%: a notch where it starts, and its own fill once
// the level is in it.
function BoostZone({ position, unity, px }: Readonly<{ position: number; unity: number; px: Px }>) {
  const boosted = position > unity;
  return (
    <>
      {boosted ? (
        <Box
          absolute
          top={0}
          bottom={0}
          radius="pill"
          bg="accentBright"
          style={{ start: pct(unity), width: pct(position - unity) }}
        />
      ) : null}
      <Box
        absolute
        top="50%"
        w={px(6)}
        h={px(6)}
        radius="circle"
        bg={boosted ? '#FFFFFF' : 'white/60'}
        style={{ start: pct(unity), transform: [{ translateX: -px(3) }, { translateY: -px(3) }] }}
      />
    </>
  );
}
