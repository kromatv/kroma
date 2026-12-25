import { useState } from 'react';
import { Dimensions, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Ground } from '#ui/components/atoms/ground';
import { IMG_FADE_MS } from '#ui/components/atoms/img';
import { style as staticStyle } from '#ui/core';
import { SplashCaption } from './splash-caption.component';
import type { Size } from '#ui/lib/layout/size';
import { SplashArt } from './splash-art.component';
import { SplashGrade } from './splash-grade.component';
import { COVER_FADE_MS, COVER_HOLD_MS } from '#ui/lib/brand/splash-look';
import { useSplashSlides } from './use-splash-slides.hook';

interface SplashCover {
  /** Full artwork URL, already resolved against the server. */
  url: string;
  /** Corner caption, e.g. "Alien: Earth · 2025". */
  caption?: string;
  /** Small overline before the caption, e.g. the localized "Film". */
  eyebrow?: string;
}

interface SplashBackdropProps {
  covers: readonly SplashCover[];
  /** How long each cover holds before the next dissolve. */
  holdMs?: number;
  style?: StyleProp<ViewStyle>;
}

function windowBox(): Size {
  const { width, height } = Dimensions.get('window');
  return { width, height };
}

function useBox() {
  const [box, setBox] = useState(windowBox);
  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setBox((was) => (was.width === width && was.height === height ? was : { width, height }));
  };
  return { box, onLayout };
}

/** The universal sign-in splash: hosts fetch `/api/splash`, map it to covers
 * and drop this behind their gate. It owns the rotation, the pre-decode of the
 * next cover, the grade that keeps a form readable, the wheel rule and the
 * caption; the host owns everything interactive above it. */
function SplashBackdrop({ covers, holdMs = COVER_HOLD_MS, style }: Readonly<SplashBackdropProps>) {
  const { slide, cover, leaving } = useSplashSlides({ covers, holdMs, fadeMs: COVER_FADE_MS });
  const { box, onLayout } = useBox();
  if (!cover) {
    return null;
  }
  const layer = { box, ms: holdMs + COVER_FADE_MS };
  const fadeMs = slide === 0 ? IMG_FADE_MS : COVER_FADE_MS;
  return (
    <Ground tone="dark" style={GROUND}>
      <Box
        fill
        bg="bg"
        overflow="hidden"
        pointerEvents="none"
        aria-hidden
        onLayout={onLayout}
        style={style}
      >
        {leaving ? (
          <SplashArt key={slide - 1} {...layer} url={leaving.url} fadeMs={COVER_FADE_MS} />
        ) : null}
        <SplashArt key={slide} {...layer} url={cover.url} fadeMs={fadeMs} />
        <SplashGrade />
        {cover.caption ? <SplashCaption caption={cover.caption} eyebrow={cover.eyebrow} /> : null}
      </Box>
    </Ground>
  );
}

const GROUND = staticStyle({ fill: true, pointerEvents: 'none' });

export type { SplashBackdropProps, SplashCover };
export { SplashBackdrop };
