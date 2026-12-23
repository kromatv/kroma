import { Color, type CurvePath, type Vector3, Vector4 } from 'three';
import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { parcelsOn, SPEED, welcomeAt } from '#site/lib/house/flow';
import { COLOR_OF, type ScreenName } from '#site/lib/house/plan';

export const MOST_PARCELS = 7;

/** What goes from the server to one screen. */
export class Stream {
  readonly color: Color;
  readonly long: number;
  /** Where each parcel is, and how bright: x, y, z, light. */
  readonly parcels = Array.from({ length: MOST_PARCELS }, () => new Vector4());
  /** How far the first parcel has come, in metres. */
  travelled: number;
  /** How bright the screen is from the last parcel that reached it. */
  welcome = 0;

  constructor(
    readonly screen: ScreenName,
    readonly path: CurvePath<Vector3>,
    ahead: number,
  ) {
    this.color = new Color(WHEEL_COLORS[COLOR_OF[screen]]);
    this.long = path.getLength();
    this.travelled = this.long + ahead;
  }

  step(seconds: number): void {
    this.travelled += SPEED * seconds;
    this.welcome = welcomeAt(this.long, this.travelled);
    const parcels = parcelsOn(this.long, this.travelled);
    for (const [index, parcel] of this.parcels.entries()) {
      const now = parcels[index];
      const at = this.path.getPointAt(Math.min(1, (now?.along ?? 0) / this.long));
      parcel.set(at.x, at.y, at.z, now?.light ?? 0);
    }
  }
}
