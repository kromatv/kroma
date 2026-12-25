import { createRoot, extend } from '@react-three/fiber';
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import type { ReactNode } from 'react';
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
import { CANVAS, type Frameloop } from './canvas';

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

/** A scene that draws into the view of an app. */
export interface GlRoot {
  draw: (frameloop: Frameloop, scene: ReactNode) => void;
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

/** Opens a scene on the pixels of a view. */
export function openRoot(gl: ExpoWebGLRenderingContext): GlRoot {
  const lab: any = globalThis;
  lab.__lab?.('context', { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, version: gl.getParameter(gl.VERSION), renderer: gl.getParameter(gl.RENDERER) });
  const root = createRoot(canvasOf(gl));
  const size = { width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, top: 0, left: 0 };
  const settings = {
    ...CANVAS,
    dpr: 1,
    size,
    gl: (defaults: WebGLRendererParameters) => rendererOn(gl, defaults),
  };
  return {
    draw: (frameloop, scene) => {
      void root.configure({ ...settings, frameloop });
      root.render(scene);
    },
    close: () => root.unmount(),
  };
}
