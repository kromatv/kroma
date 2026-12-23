import { Animated, type ViewStyle } from 'react-native';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { SubtitleRenderer } from '../subtitle-renderer';
import type { StageProps } from './stage.component';
import { cueWhileHere } from './stage-elsewhere';
import { StageOverlay } from './stage-overlay.component';

const sDefinition = styles({ inert: { pointerEvents: 'none' } });

type StageCaptionsProps = Readonly<
  Pick<StageProps, 'controller' | 'appearance' | 'clearance' | 'locked' | 'elsewhere'> & {
    box: ViewStyle;
  }
>;

/** What is drawn on the picture and follows it onto the card: the subtitles, and
 * the spinner or the failure. */
export function StageCaptions(props: StageCaptionsProps) {
  const { controller: c, appearance, clearance, locked, elsewhere, box } = props;
  const s = useStyles(sDefinition);
  return (
    <Animated.View style={[box, s.inert]}>
      <SubtitleRenderer
        positionSec={c.cur}
        playing={c.playing && !c.waiting}
        subtitles={c.subtitles}
        activeIndex={cueWhileHere(c.subtitleIndex, elsewhere)}
        appearance={appearance}
        clearance={clearance}
        onTrackFailed={c.markSubtitleFailed}
      />
      {locked ? null : (
        <StageOverlay
          error={c.error}
          hint={c.errorHint}
          waiting={c.waiting}
          reason={c.waitReason}
        />
      )}
    </Animated.View>
  );
}
