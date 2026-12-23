import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { cueBottom } from '#ui/components/organisms/player/lib/cue-bottom';
import type { SubtitleAppearance } from '#ui/components/organisms/player/lib/subtitle-appearance';
import {
  subtitleStyle,
  subtitleWindowStyle,
} from '#ui/components/organisms/player/lib/subtitle-style';
import type { PlayerSub } from '#ui/components/organisms/player/types';
import { style, useStyleScope } from '#ui/core';
import { useCueLine } from './cue-line.hook';
import { useCueTrack } from './cue-track.hook';

const NO_POINTER = style({ pointerEvents: 'none' });

interface SubtitleRendererProps {
  /** Absolute playback position in seconds. */
  positionSec: number;
  /** Whether the picture is moving: false while paused and while the player waits for data. */
  playing: boolean;
  /** Bumped on every seek so the renderer can re-sync its cue search. */
  seekNonce?: number;
  subtitles: PlayerSub[];
  activeIndex: number | null;
  appearance: SubtitleAppearance;
  /** Height of the controls drawn over the picture's foot, 0 when none are up. */
  clearance: number;
  /** The active track's WebVTT could not be fetched, or held zero cues. The
   *  HOST decides what that means (mark the picker row unavailable, fall back
   *  to off) - a renderer that swallows the failure leaves a settings row that
   *  silently does nothing, which reads as a broken app. */
  onTrackFailed?: (index: number) => void;
}

/**
 * One position-driven subtitle renderer for web AND TV. It fetches the active
 * track's WebVTT itself (cross-origin `<track>` cues never load when the app and
 * media server differ in origin), caches the parsed cues per url, and renders the
 * cue that contains the current position. The position is interpolated locally
 * while playing so coarse engine clocks (AVPlay/timeupdate) stay in sync.
 */
export function SubtitleRenderer({
  positionSec,
  playing,
  seekNonce,
  subtitles,
  activeIndex,
  appearance,
  clearance,
  onTrackFailed,
}: Readonly<SubtitleRendererProps>) {
  const url = subtitles.find((s) => s.index === activeIndex)?.url ?? null;
  const cues = useCueTrack(url, () => {
    if (activeIndex != null) {
      onTrackFailed?.(activeIndex);
    }
  });
  const text = useCueLine({ cues, positionSec, playing, seekNonce });

  return text ? <CueBand text={text} appearance={appearance} clearance={clearance} /> : null;
}

interface CueBandProps extends Pick<SubtitleRendererProps, 'appearance' | 'clearance'> {
  text: string;
}

function CueBand({ text, appearance, clearance }: Readonly<CueBandProps>) {
  const scope = useStyleScope();
  // Multi-line cues keep their hard breaks, which <Text> already does for newlines.
  const line = <Text style={subtitleStyle(appearance, scope)}>{text}</Text>;

  return (
    <Box
      nativeID={SUBTITLE_LAYER_ID}
      absolute
      start={0}
      end={0}
      bottom={cueBottom(clearance)}
      z={3}
      align="center"
      gap={7}
      px="8%"
      style={NO_POINTER}
    >
      {/* CEA-708 has three layers: text, its background box, and the WINDOW the
          cue sits in. The window is a container, so it only renders when
          visible: an always-present wrapper would be a node + style array per
          cue for nothing. */}
      {appearance.windowOpacity > 0 ? (
        <Box style={subtitleWindowStyle(appearance, scope)}>{line}</Box>
      ) : (
        line
      )}
    </Box>
  );
}

/** The cue band's DOM id, present only while a cue is on screen. A shell drawing
 * the picture on a plane behind the page measures it to keep the band out of the
 * plane's way. */
export const SUBTITLE_LAYER_ID = 'kroma-player-subtitles';
