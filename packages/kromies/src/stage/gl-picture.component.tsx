import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import { type ReactNode, useEffect, useReducer, useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { Boundary } from './boundary';
import { type Frameloop, SHARPEST } from './canvas';
import { type GlRoot, openRoot } from './gl-root';
import type { GiveUp, Sight } from './pace';

const SAMPLES = 4;

/** How large the view is that is drawn, of the size it is shown at. It has every pixel of the
 *  screen, and a screen has more than fur needs. */
const DRAWN = Math.min(1, SHARPEST / PixelRatio.get());

/** Milliseconds until OpenGL begins. It holds the app when it does, so what stands in for the scene
 *  is on the screen by then. */
const SOON = 50;

interface GlPictureProps {
  frameloop: Frameloop;
  /** Whether the scene is there, and can be drawn. */
  set: boolean;
  /** Told whether the scene is on the screen. */
  onOpen: (isOpen: boolean) => void;
  children: ReactNode;
}

interface Life {
  root: GlRoot | null;
  stage: 'set' | Sight;
}

/** A phone may take a view back and make another, so what a root tells counts only while it is the
 *  one on the screen. */
function next(life: Life, news: Life): Life {
  return news.stage === 'set' || news.root === life.root ? news : life;
}

type Fail = (why: Error) => void;

const NO_MORE = {
  slow: 'this phone is too slow to draw it',
  broken: 'a frame could not be drawn',
};

const asError = (cause: unknown, said: string): Error =>
  cause instanceof Error ? cause : new Error(said, { cause });

interface Act {
  root: GlRoot | null;
  /** Whether it is time for it. */
  isOn: boolean;
  tell: (news: Life) => void;
  onFail: Fail;
}

function useOpening({ root, isOn, tell, onFail }: Act): void {
  useEffect(() => {
    if (root && isOn) {
      root.open().then((sight) => tell({ root, stage: sight }), onFail);
    }
  }, [root, isOn, tell, onFail]);
}

function usePlay({ root, isOn, tell, onFail }: Act): void {
  useEffect(() => {
    const giveUp: GiveUp = (why, cause) =>
      why === 'gone' ? tell({ root, stage: 'gone' }) : onFail(asError(cause, NO_MORE[why]));
    return isOn ? root?.play(giveUp) : undefined;
  }, [root, isOn, tell, onFail]);
}

function useLife({ frameloop, set, onOpen }: GlPictureProps, onFail: Fail) {
  const [{ root, stage }, tell] = useReducer(next, { root: null, stage: 'set' });
  const isDue = set && stage === 'set' && frameloop !== 'never';
  const isOpen = stage === 'open';
  useEffect(() => root?.close, [root]);
  useOpening({ root, isOn: isDue, tell, onFail });
  usePlay({ root, isOn: isOpen && frameloop === 'always', tell, onFail });
  useEffect(() => {
    onOpen(isOpen);
    return () => onOpen(false);
  }, [isOpen, onOpen]);
  return { root, isOpen, tell };
}

/** Begins a scene in the view that the phone made, and again in each one that it makes later. */
function useView(tell: (news: Life) => void, onFail: Fail) {
  const [gl, setGl] = useState<ExpoWebGLRenderingContext | null>(null);
  useEffect(() => {
    if (!gl) {
      return undefined;
    }
    tell({ root: null, stage: 'set' });
    const begin = () => {
      try {
        tell({ root: openRoot(gl), stage: 'set' });
      } catch (cause) {
        onFail(asError(cause, 'the scene cannot start'));
      }
    };
    const soon = setTimeout(begin, SOON);
    return () => clearTimeout(soon);
  }, [gl, tell, onFail]);
  return setGl;
}

/** The canvas of a stage in an app: a view that OpenGL draws in. */
export function GlPicture(props: Readonly<GlPictureProps>) {
  const { frameloop, children } = props;
  const [failure, setFailure] = useState<Error | null>(null);
  const { root, isOpen, tell } = useLife(props, setFailure);
  const begin = useView(tell, setFailure);

  useEffect(() => {
    root?.set(
      <Boundary fallback={null} onError={setFailure}>
        {children}
      </Boundary>,
      isOpen && frameloop === 'demand' ? 'demand' : 'never',
    );
  }, [root, isOpen, frameloop, children]);

  if (failure) {
    throw failure;
  }
  return (
    <View style={s.drawn}>
      <GLView style={StyleSheet.absoluteFill} msaaSamples={SAMPLES} onContextCreate={begin} />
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
