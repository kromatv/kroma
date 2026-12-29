import { GlFilmView } from '@kromatv/gl-film';
import { View } from 'react-native';
import { styles } from '#ui/core/styles';
import { Portal } from '#ui/lib/overlay/portal.component';
import { useAlone } from './alone.hook';
import { useFilm } from './film.hook';
import { useIntroKeys } from './intro-keys.hook';
import { useIntroRun } from './intro-run.hook';

export interface KromaIntroProps {
  /** Whether the app under the intro can be shown. The logo waits for it, twelve seconds at most. */
  isAppReady: boolean;
  /** Plays all of the film, and not only its end. The first opening of a day does by default. */
  isWhole?: boolean;
  /** The intro covers the app, in black: a splash over it can go. The film waits until it did. */
  onShown?: () => void;
  /** The app is all there is to be seen: the intro ended, was skipped, or cannot be drawn. */
  onDone: () => void;
}

/**
 * KROMA's brand film over the app, with its sound: beams of light wind up into the logo, whose wheel
 * opens onto the app. It plays once a day; the other openings show the logo at once and open it, in
 * silence. Any OK, Play or Back, and any touch, skips to the logo. Somebody who asked their device for
 * less motion never sees it.
 */
export function KromaIntro(props: Readonly<KromaIntroProps>) {
  const { film, ...part } = useFilm({ asked: props.isWhole });
  const { isAlone, cover } = useAlone(props.onShown);
  const run = useIntroRun({ ...props, ...part, isAlone });
  const { begun, isSeen, mayEnd, isLoaded, press, skip, done } = run;
  useIntroKeys(skip);

  return (
    <Portal>
      <View
        role="img"
        aria-label="KROMA"
        style={[s.stage, !isSeen && s.dark]}
        onLayout={() => void cover()}
        onStartShouldSetResponder={() => true}
        onResponderRelease={press}
      >
        {isAlone && (
          <GlFilmView
            film={film}
            begun={begun}
            mayEnd={mayEnd}
            onReady={isLoaded}
            onEnd={done}
            onFail={done}
          />
        )}
      </View>
    </Portal>
  );
}

const s = styles({
  stage: { fill: true, z: 9999 },
  dark: { bg: 'black' },
});
