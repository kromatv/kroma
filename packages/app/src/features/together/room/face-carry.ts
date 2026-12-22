import { type GestureResponderHandlers, PanResponder } from 'react-native';
import type { PixelPoint } from '#app/features/together/room/face-corner';

const SLOP = 4;
const THROW_MS = 120;

const DROPPED: PixelPoint = { x: 0, y: 0 };

type Carried = (by: PixelPoint) => void;

/** The drag that carries the faces with the finger or the pointer. `onMove`
 *  hears how far they are from their corner, null once nobody holds them, and
 *  `handlers` go on the view that is dragged. */
export class FaceCarry {
  readonly handlers: GestureResponderHandlers;
  private readonly onMove: (by: PixelPoint | null) => void;
  private onDrop: Carried = () => undefined;
  private moved = false;

  constructor(onMove: (by: PixelPoint | null) => void) {
    this.onMove = onMove;
    this.handlers = PanResponder.create({
      onStartShouldSetPanResponderCapture: () => this.touch(),
      onMoveShouldSetPanResponderCapture: (_event, { dx, dy }) => Math.hypot(dx, dy) > SLOP,
      onPanResponderMove: (_event, { dx, dy }) => this.move({ x: dx, y: dy }),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_event, { dx, dy, vx, vy }) =>
        this.drop({ x: dx + vx * THROW_MS, y: dy + vy * THROW_MS }),
      onPanResponderTerminate: () => this.drop(DROPPED),
    }).panHandlers;
  }

  /** Whether the last touch carried the faces, so that it was no press. */
  get carried(): boolean {
    return this.moved;
  }

  /** Has `onDrop` told of each drop from now on: how far the faces were
   *  carried, a throw counting for a little more. Gives what stops it. */
  dropsOn(onDrop: Carried): () => void {
    this.onDrop = onDrop;
    return () => {
      this.onDrop = () => undefined;
    };
  }

  private touch(): boolean {
    this.moved = false;
    return false;
  }

  private move(by: PixelPoint): void {
    this.moved = true;
    this.onMove(by);
  }

  private drop(by: PixelPoint): void {
    this.onMove(null);
    this.onDrop(by);
  }
}
