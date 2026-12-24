// WebKitGTK paints an opaque background whatever alpha the page or the window
// asks for (measured on SteamOS 3.8: an rgba(0,0,255,0.5) body came back as solid
// rgb(0,0,250) over magenta), so no alpha ever lets the picture through. What
// does is a shape: the mpv plane is an X11 child window of the app window, and
// the X SHAPE extension limits it to the picture's box, with no alpha and no
// compositing manager involved.
//
// A pixel inside the plane belongs to mpv's window, so the page cannot draw there
// at all. The chrome is therefore measured and handed over as COVERS, and the
// shell takes those rectangles out of the plane's shape: video everywhere in the
// picture's box except where the chrome actually paints, chrome everywhere else.
// What is measured is a layer's painted leaves, not its box - the chrome is laid
// out as full-stage containers, and shaping around those would hide the picture
// behind transparent air.

import { PLAYER_PICTURE_ID, PLAYER_ROOT_ID, PLAYER_STAGE_ID } from '@kromatv/ui';
import { boxOf, chromeLayers, coversOver, type Layer } from './chrome-covers';
import { type HoleRect, type HoleShape, holeShape, moved } from './hole-shape';

// Measuring every painted leaf of the chrome forces layout; ten times a second
// follows a fade closely enough and costs a sixth of every frame.
const MEASURE_EVERY_MS = 100;

type Invoke = (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;

function tauriInvoke(): Invoke | null {
  const bridge = (globalThis as { __TAURI__?: { core?: { invoke?: Invoke } } }).__TAURI__;
  return bridge?.core?.invoke ?? null;
}

const WHOLE_WINDOW: HoleRect = { x: 0, y: 0, w: 1, h: 1 };

function marginArgs(rect: HoleRect | null): [string, number][] {
  const { x, y, w, h } = rect ?? WHOLE_WINDOW;
  return [
    ['video-margin-ratio-left', x],
    ['video-margin-ratio-top', y],
    ['video-margin-ratio-right', Math.max(0, 1 - (x + w))],
    ['video-margin-ratio-bottom', Math.max(0, 1 - (y + h))],
  ];
}

function push(invoke: Invoke, shape: HoleShape | null): void {
  const { rect, covers } = shape ?? { rect: null, covers: [] };
  invoke('video_hole_set', { rect, covers }).catch(() => undefined);
  for (const [prop, value] of marginArgs(rect)) {
    invoke('mpv_command', { args: ['set_property', prop, value] }).catch(() => undefined);
  }
}

/** Whether the picture is drawn by a native plane the shell cuts into the page,
 *  which is what the Linux shell does and no other desktop OS needs. */
export function nativePlane(): boolean {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  return /Linux/i.test(ua) && !/Android/i.test(ua);
}

// The picture's own box: the card while the settings shrink it.
const pictureOn = (stage: Element): Element => document.getElementById(PLAYER_PICTURE_ID) ?? stage;

function measured(stage: Element, layers: readonly Layer[]): HoleShape | null {
  const size = { width: window.innerWidth, height: window.innerHeight };
  return holeShape(boxOf(pictureOn(stage)), coversOver(layers), size);
}

// A resize keeps the fractions but moves their pixels, so an expired shape has to
// be re-cut even though nothing in the page moved.
function createHole(cut: (shape: HoleShape | null) => void) {
  let last: HoleShape | null = null;
  let expired = true;
  return {
    isExpired: () => expired,
    expire: () => {
      expired = true;
    },
    offer: (shape: HoleShape | null) => {
      if (expired || moved(shape, last)) {
        expired = false;
        last = shape;
        cut(shape);
      }
    },
  };
}

function createTracker(hole: ReturnType<typeof createHole>): () => void {
  let layers: Layer[] = [];
  let frame: number | null = null;
  let measuredAt = 0;

  const tick = (now: number) => {
    const stage = document.getElementById(PLAYER_STAGE_ID);
    if (!stage) {
      frame = null;
      hole.offer(null);
      return;
    }
    if (hole.isExpired() || now - measuredAt >= MEASURE_EVERY_MS) {
      measuredAt = now;
      hole.offer(measured(stage, layers));
    }
    frame = requestAnimationFrame(tick);
  };

  return () => {
    const root = document.getElementById(PLAYER_ROOT_ID);
    const stage = document.getElementById(PLAYER_STAGE_ID);
    layers = root && stage ? chromeLayers(root, stage) : [];
    if (stage && frame === null) {
      frame = requestAnimationFrame(tick);
    }
  };
}

/**
 * Track the picture's box for as long as the player is on screen, shaping the
 * plane to it and pointing mpv's picture at the same rect. The frame loop runs
 * only while the player is mounted, and only sends a shape that moved.
 */
export function installVideoHole(): void {
  const invoke = tauriInvoke();
  if (!invoke || !nativePlane()) {
    return;
  }
  const hole = createHole((shape) => push(invoke, shape));
  const sync = createTracker(hole);
  new MutationObserver(sync).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('resize', () => {
    hole.expire();
    sync();
  });
  sync();
}
