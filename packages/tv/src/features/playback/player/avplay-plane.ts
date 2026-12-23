// AVPlay's coordinate space is the app's fixed 1920x1080 canvas.

import type { PlaneRect } from '@kromatv/ui';
import { bestEffort } from '#tv/features/playback/player/avplay-calls';
import type { AvplayApi } from '#tv/shared/playback/engine';

const AVPLAY_W = 1920;
const AVPLAY_H = 1080;

interface PlaneBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const FULL_PLANE: PlaneBox = { x: 0, y: 0, w: AVPLAY_W, h: AVPLAY_H };

function planeBox(rect: PlaneRect | null): PlaneBox {
  if (!rect) {
    return FULL_PLANE;
  }
  return {
    x: Math.round(rect.x * AVPLAY_W),
    y: Math.round(rect.y * AVPLAY_H),
    w: Math.round(rect.w * AVPLAY_W),
    h: Math.round(rect.h * AVPLAY_H),
  };
}

function sameBox(a: PlaneBox, b: PlaneBox): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

/** The hardware plane AVPlay draws on, the whole canvas until it is resized. */
export class AvplayPlane {
  private readonly api: AvplayApi;
  private box = FULL_PLANE;

  constructor(api: AvplayApi) {
    this.api = api;
  }

  /** Asks for the plane, which AVPlay forgets at each open. */
  show(): void {
    const { x, y, w, h } = this.box;
    this.api.setDisplayRect(x, y, w, h);
  }

  /** Resizes the plane to a fraction-rect, or to the whole canvas for `null`. Each
   * `setDisplayRect` hits the hardware compositor, so the box already on screen is
   * not asked for again. */
  resize(rect: PlaneRect | null): void {
    const next = planeBox(rect);
    if (sameBox(next, this.box)) {
      return;
    }
    this.box = next;
    bestEffort(() => this.show());
  }

  describe(): string {
    const { x, y, w, h } = this.box;
    return `${x},${y} ${w}×${h}`;
  }
}
