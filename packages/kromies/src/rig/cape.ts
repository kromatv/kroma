import { PlaneGeometry } from 'three';

const ACROSS = 40;
const DOWN = 24;

/** Radians a second. */
const WIND = 2.6;

const TOP = 0.5;
const LONG = 0.42;

/** A cape that hangs from behind a resting body and moves in the wind. */
export class CapeGeometry extends PlaneGeometry {
  constructor() {
    super(1, 1, ACROSS, DOWN);
    this.blow(0);
  }

  /** How it hangs after so many seconds of wind. */
  blow(seconds: number): void {
    const wind = WIND * seconds;
    const position = this.getAttribute('position');
    const uv = this.getAttribute('uv');
    for (let corner = 0; corner < position.count; corner += 1) {
      const across = 2 * uv.getX(corner) - 1;
      const down = 1 - uv.getY(corner);
      const swing = Math.sin(3.2 * across + 5 * down - wind) * down;
      position.setXYZ(
        corner,
        across * (0.27 + 0.26 * down) + 0.02 * Math.sin(wind) * down,
        TOP - LONG * down + 0.012 * swing,
        -0.075 - 0.14 * down - 0.028 * swing,
      );
    }
    position.needsUpdate = true;
    this.computeVertexNormals();
  }
}
