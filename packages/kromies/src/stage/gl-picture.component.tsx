import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { Boundary } from './boundary';
import { type Frameloop, SHARPEST } from './canvas';
import { type GlRoot, openRoot } from './gl-root';

const SAMPLES = 4;

/** How large the view is that is drawn, of the size it is shown at. It has every pixel of the
 *  screen, and a screen has more than fur needs. */
const DRAWN = Math.min(1, SHARPEST / PixelRatio.get());

interface GlPictureProps {
  frameloop: Frameloop;
  children: ReactNode;
}

/** The canvas of a stage in an app: a view that OpenGL draws in. */
export function GlPicture({ frameloop, children }: Readonly<GlPictureProps>) {
  const [root, setRoot] = useState<GlRoot | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const open = useCallback((gl: ExpoWebGLRenderingContext) => setRoot(openRoot(gl)), []);

  useEffect(() => {
    root?.draw(
      frameloop,
      <Boundary fallback={null} onError={setFailure}>
        {children}
      </Boundary>,
    );
  }, [root, frameloop, children]);
  useEffect(() => root?.close, [root]);

  if (failure) {
    throw failure;
  }
  return (
    <View style={s.drawn}>
      <GLView style={StyleSheet.absoluteFill} msaaSamples={SAMPLES} onContextCreate={open} />
    </View>
  );
}

const s = StyleSheet.create({
  drawn: {
    width: `${100 * DRAWN}%`,
    height: `${100 * DRAWN}%`,
    transform: [{ scale: 1 / DRAWN }],
    transformOrigin: 'top left',
  },
});
