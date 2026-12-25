// WebKitGTK paints an opaque background whatever alpha it is asked for (measured on SteamOS 3.8).
// The mpv plane is an X11 child window, so the X SHAPE extension cuts it to the picture's box less
// the chrome. The page draws nothing inside that shape, so each painted leaf is measured: the
// layers are full-stage containers, and would hide the picture behind air.

import { PLAYER_PICTURE_ID, PLAYER_ROOT_ID, PLAYER_STAGE_ID } from '@kromatv/ui';
import { boxOf, chromeLayers, coversOver, type Layer } from './chrome-covers';
import { type HoleRect, type HoleShape, holeShape, moved } from './hole-shape';
import { type Invoke, tauriInvoke } from './tauri-invoke';

// Measuring forces layout: ten times a second follows a fade, for a sixth of every frame.
const MEASURE_EVERY_MS = 100;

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

const pictureOn = (stage: Element): Element => document.getElementById(PLAYER_PICTURE_ID) ?? stage;

function measured(stage: Element, layers: readonly Layer[]): HoleShape | null {
  const size = { width: window.innerWidth, height: window.innerHeight };
  return holeShape(boxOf(pictureOn(stage)), coversOver(layers), size);
}

// A resize keeps the fractions but moves their pixels, so the same shape is cut again.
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
