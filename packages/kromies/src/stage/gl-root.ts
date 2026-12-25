import { createRoot, extend } from '@react-three/fiber';
import { File } from 'expo-file-system';
import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import { createElement, Fragment, type ReactNode, useEffect } from 'react';
import {
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  WebGLRenderer,
  type WebGLRendererParameters,
} from 'three';
import { CANVAS } from './canvas';
import { type GiveUp, play, type Sight } from './pace';

extend({
  DirectionalLight,
  Group,
  HemisphereLight,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
});

const NOTHING = () => undefined;

/** A corner of the picture, no smaller than what iOS can make an image of. */
const CORNER = { x: 0, y: 0, width: 16, height: 16 };

/** A scene that draws into the view of an app. */
export interface GlRoot {
  /** Puts the scene there. With `demand` it draws again when something changes. */
  set: (scene: ReactNode, frameloop: 'demand' | 'never') => void;
  /** Draws the first frame, and resolves when it is there. The app goes on meanwhile. */
  open: () => Promise<Sight>;
  /** Draws every frame from then on, until it is told to stop or gives up. */
  play: (giveUp: GiveUp) => () => void;
  close: () => void;
}

function isCanvas(thing: object): thing is HTMLCanvasElement {
  return 'getContext' in thing;
}

/** What three.js asks of the canvas of a page, for a view that has none. */
function canvasOf(gl: ExpoWebGLRenderingContext): HTMLCanvasElement {
  const canvas = {
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    style: {},
    getContext: () => gl,
    addEventListener: NOTHING,
    removeEventListener: NOTHING,
  };
  if (!isCanvas(canvas)) {
    throw new TypeError('the view cannot stand in for a canvas');
  }
  return canvas;
}

/** Hands each frame to the screen, which the view of an app does not do on its own. What is drawn
 *  into a texture on the way is no frame. */
function rendererOn(
  gl: ExpoWebGLRenderingContext,
  settings: WebGLRendererParameters,
): WebGLRenderer {
  const renderer = new WebGLRenderer({ ...settings, ...CANVAS.gl, context: gl });
  const render = renderer.render.bind(renderer);
  renderer.render = (scene, camera) => {
    const lab: any = globalThis;
    const from = performance.now();
    render(scene, camera);
    if (!renderer.getRenderTarget()) {
      gl.endFrameEXP();
      lab.__frame?.(performance.now() - from, renderer.info.render.calls, renderer.info.render.triangles);
    }
  };
  return renderer;
}

/** Resolves once OpenGL has done all it was asked. The view is gone when the phone took it back, as
 *  Android does under another page. Any answer of OpenGL's own would hold the app until
 *  then, and as long as the app is in the background: only a snapshot does not. */
async function drawn(gl: ExpoWebGLRenderingContext): Promise<Sight> {
  const lab: any = globalThis;
  const from = performance.now();
  try {
    const { localUri } = await GLView.takeSnapshotAsync(gl, { rect: CORNER });
    lab.__lab?.('drawn', { after: Math.round(performance.now() - from) });
    new File(localUri).delete();
    return 'open';
  } catch {
    lab.__lab?.('gone', {});
    return 'gone';
  }
}

function Placed({ onPlaced }: Readonly<{ onPlaced: () => void }>) {
  useEffect(onPlaced, [onPlaced]);
  return null;
}

/** Says when a scene is there. A root puts it there in its own time. */
function placing() {
  let onPlaced: () => void = NOTHING;
  const placed = new Promise<void>((resolve) => {
    onPlaced = resolve;
  });
  const withNews = (scene: ReactNode) =>
    createElement(Fragment, null, scene, createElement(Placed, { onPlaced }));
  return { placed, withNews };
}

function settingsOf(gl: ExpoWebGLRenderingContext) {
  return {
    ...CANVAS,
    dpr: 1,
    size: { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, top: 0, left: 0 },
    gl: (defaults: WebGLRendererParameters) => rendererOn(gl, defaults),
  };
}

/** Opens a scene on the pixels of a view. */
export function openRoot(gl: ExpoWebGLRenderingContext): GlRoot {
  const lab: any = globalThis;
  lab.__lab?.('context', { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, version: gl.getParameter(gl.VERSION), renderer: gl.getParameter(gl.RENDERER) });
  const root = createRoot(canvasOf(gl));
  const settings = settingsOf(gl);
  void root.configure({ ...settings, frameloop: 'never' });
  const store = root.render(null);
  const { placed, withNews } = placing();
  const draw = (seconds: number) => {
    const { advance, clock } = store.getState();
    advance(clock.elapsedTime + seconds);
  };
  return {
    set: (scene, frameloop) => {
      void root.configure({ ...settings, frameloop });
      root.render(withNews(scene));
    },
    open: async () => {
      await placed;
      const { gl: renderer, scene, camera } = store.getState();
      const lab: any = globalThis;
      const from = performance.now();
      renderer.compile(scene, camera);
      lab.__lab?.('compile asked', { ms: Math.round(performance.now() - from) });
      gl.endFrameEXP();
      if ((await drawn(gl)) === 'gone') {
        return 'gone';
      }
      const first = performance.now();
      draw(0);
      lab.__lab?.('first frame asked', { ms: Math.round(performance.now() - first) });
      return drawn(gl);
    },
    play: (giveUp) => play({ draw, drawn: () => drawn(gl), giveUp }),
    close: () => root.unmount(),
  };
}
