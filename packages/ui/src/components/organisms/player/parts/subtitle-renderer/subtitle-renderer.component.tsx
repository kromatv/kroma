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
import { SUBTITLE_LAYER_ID } from './layer-id';
import { PictureSubtitles } from './picture-subtitles.component';

const NO_POINTER = style({ pointerEvents: 'none' });

interface SubtitleRendererProps {
  /** Absolute playback position in seconds. */
  positionSec: number;
  /** Whether the picture is moving: false while paused and while the player waits for data. */
  playing: boolean;
  subtitles: PlayerSub[];
  activeIndex: number | null;
  appearance: SubtitleAppearance;
  /** Height of the controls drawn over the picture's foot, 0 when none are up. */
  clearance: number;
  /** The active track could not be fetched, or held zero cues. The
   *  HOST decides what that means (mark the picker row unavailable, fall back
   *  to off) - a renderer that swallows the failure leaves a settings row that
   *  silently does nothing, which reads as a broken app. */
  onTrackFailed?: (index: number) => void;
}

/**
 * One position-driven subtitle renderer for web AND TV. It reads the active track
 * itself (cross-origin `<track>` cues never load when the app and media server
 * differ in origin) and draws what the current position holds: a line of text, or
 * the pictures of a disc. The position is interpolated locally while playing so
 * coarse engine clocks (AVPlay/timeupdate) stay in sync.
 */
export function SubtitleRenderer({
  subtitles,
  activeIndex,
  appearance,
  onTrackFailed,
  ...on
}: Readonly<SubtitleRendererProps>) {
  const track = subtitles.find((s) => s.index === activeIndex);
  const url = track?.url ?? null;
  const reportFailed = () => {
    if (activeIndex != null) {
      onTrackFailed?.(activeIndex);
    }
  };

  return url && track?.pictures ? (
    <PictureSubtitles
      {...on}
      key={url}
      url={url}
      seconds={track.pictures}
      onFailed={reportFailed}
    />
  ) : (
    <TextSubtitles {...on} url={url} appearance={appearance} onFailed={reportFailed} />
  );
}

interface TextSubtitlesProps extends Pick<
  SubtitleRendererProps,
  'positionSec' | 'playing' | 'appearance' | 'clearance'
> {
  url: string | null;
  onFailed: () => void;
}

function TextSubtitles({ url, onFailed, ...props }: Readonly<TextSubtitlesProps>) {
  const { positionSec, playing, appearance, clearance } = props;
  const cues = useCueTrack(url, onFailed);
  const text = useCueLine({ cues, positionSec, playing });

  return text ? <CueBand text={text} appearance={appearance} clearance={clearance} /> : null;
}

interface CueBandProps extends Pick<SubtitleRendererProps, 'appearance' | 'clearance'> {
  text: string;
}

function CueBand({ text, appearance, clearance }: Readonly<CueBandProps>) {
  const scope = useStyleScope();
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
      {/* Only when visible: an empty wrapper would be a node and a style per cue. */}
      {appearance.windowOpacity > 0 ? (
        <Box style={subtitleWindowStyle(appearance, scope)}>{line}</Box>
      ) : (
        line
      )}
    </Box>
  );
}
