import { GlFilmView } from '@kromatv/gl-film';
import { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { styles } from '#ui/core/styles';
import { lightFilm } from '#ui/lib/brand/light/film';
import { useReducedMotion } from '#ui/lib/motion/reduced-motion.hook';
import { Portal } from '#ui/lib/overlay/portal.component';
import { useAfter } from './after.hook';
import { useIntroKeys } from './intro-keys.hook';
import { useIntroRun } from './intro-run.hook';

export interface KromaIntroProps {
  /** Whether the app under the intro can be shown. The logo waits for it, twelve seconds at most. */
  isAppReady: boolean;
  /** The film begins: a splash over it can go. */
  onBegin?: () => void;
  /** The app is all there is to be seen: the intro ended, was skipped, or cannot be drawn. */
  onDone: () => void;
}

/**
 * KROMA's brand film over the app, with its sound: beams of light wind up into the logo, whose wheel
 * opens onto the app. Any OK, Play or Back, and any touch, skips to the logo. Somebody who asked their
 * device for less motion never sees it.
 */
export function KromaIntro(props: Readonly<KromaIntroProps>) {
  const { width, height } = useWindowDimensions();
  const film = useMemo(() => lightFilm(width, height), [width, height]);
  const { begun, isSeen, mayEnd, isLoaded, press, skip, done } = useIntroRun(props);
  useIntroKeys(skip);
  useAfter({ ms: 0, while: useReducedMotion() }, () => {
    console.error('IntroLab less motion');
    done();
  });
  useAfter({ ms: 0, while: true }, () => console.error(`IntroLab mounted ${width} x ${height}`));

  return (
    <Portal>
      <View
        role="img"
        aria-label="KROMA"
        style={[s.stage, !isSeen && s.dark]}
        onStartShouldSetResponder={() => true}
        onResponderRelease={press}
      >
        <GlFilmView
          film={film}
          begun={begun}
          mayEnd={mayEnd}
          onReady={isLoaded}
          onEnd={() => {
            console.error('IntroLab end');
            done();
          }}
          onFail={() => {
            console.error('IntroLab fail');
            done();
          }}
        />
      </View>
    </Portal>
  );
}

const s = styles({
  stage: { fill: true, z: 9999 },
  dark: { bg: 'black' },
});
