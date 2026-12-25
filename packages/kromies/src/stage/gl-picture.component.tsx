import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import { type ReactNode, useEffect, useState } from 'react';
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
  /** Whether the scene is there, and can be drawn. */
  set: boolean;
  /** Told when the first frame is on the screen. */
  onOpen: () => void;
  children: ReactNode;
}

type Fail = (why: Error) => void;

function useRoot(onFail: Fail) {
  const [root, setRoot] = useState<GlRoot | null>(null);
  const create = (gl: ExpoWebGLRenderingContext) => {
    try {
      setRoot(openRoot(gl));
    } catch (cause) {
      onFail(new Error('the scene cannot start', { cause }));
    }
  };
  useEffect(() => root?.close, [root]);
  return { root, create };
}

function useOpened(root: GlRoot | null, onOpen: () => void, onFail: Fail) {
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (opened) {
      return;
    }
    root?.open().then(() => {
      setOpened(true);
      onOpen();
    }, onFail);
  }, [root, opened, onOpen, onFail]);
  return opened;
}

/** The canvas of a stage in an app: a view that OpenGL draws in. */
export function GlPicture({ frameloop, set, onOpen, children }: Readonly<GlPictureProps>) {
  const [failure, setFailure] = useState<Error | null>(null);
  const { root, create } = useRoot(setFailure);
  const opened = useOpened(set && frameloop !== 'never' ? root : null, onOpen, setFailure);

  useEffect(() => {
    root?.set(
      <Boundary fallback={null} onError={setFailure}>
        {children}
      </Boundary>,
      opened && frameloop === 'demand' ? 'demand' : 'never',
    );
  }, [root, opened, frameloop, children]);
  useEffect(
    () => (opened && frameloop === 'always' ? root?.play(setFailure) : undefined),
    [root, opened, frameloop],
  );

  if (failure) {
    throw failure;
  }
  return (
    <View style={s.drawn}>
      <GLView style={StyleSheet.absoluteFill} msaaSamples={SAMPLES} onContextCreate={create} />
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
