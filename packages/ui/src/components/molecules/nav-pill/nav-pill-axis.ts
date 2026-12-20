import { PanResponder, type PanResponderInstance } from 'react-native';
import type { LensRect, NavPillOrientation, SlideTarget } from './nav-pill-context';

// Inside the slop a touch is a tap and belongs to the item's own pressable.
const SLIDE_SLOP = 8;

/** The part of a pan gesture a capsule's slide reads. */
export interface Drag {
  dx: number;
  dy: number;
  moveX: number;
  moveY: number;
}

/** Where the capsule's box starts on the page. */
export interface Edge {
  left: number;
  top: number;
}

/** The direction a capsule lays its items in and runs its lens and slide along,
 *  and how a small capsule spans the other way: across its dock as a row, to
 *  its items' width as a column. */
export interface Axis {
  name: NavPillOrientation;
  row: boolean;
  slideX: boolean;
  span: 'stretch' | undefined;
  claims(drag: Drag): boolean;
  along(drag: Drag): number;
  start(edge: Edge): number;
  middle(rect: LensRect): number;
}

const HORIZONTAL: Axis = {
  name: 'horizontal',
  row: true,
  slideX: true,
  span: 'stretch',
  claims: (drag) => Math.abs(drag.dx) > SLIDE_SLOP && Math.abs(drag.dx) > Math.abs(drag.dy),
  along: (drag) => drag.moveX,
  start: (edge) => edge.left,
  middle: (rect) => rect.x + rect.width / 2,
};

const VERTICAL: Axis = {
  name: 'vertical',
  row: false,
  slideX: false,
  span: undefined,
  claims: (drag) => Math.abs(drag.dy) > SLIDE_SLOP && Math.abs(drag.dy) > Math.abs(drag.dx),
  along: (drag) => drag.moveY,
  start: (edge) => edge.top,
  middle: (rect) => rect.y + rect.height / 2,
};

/** The axis of a capsule laid out in `orientation`, a row when unset. */
export function axisOf(orientation?: NavPillOrientation): Axis {
  return orientation === 'vertical' ? VERTICAL : HORIZONTAL;
}

/** The target whose middle lies nearest `at` along the axis, or null while
 *  none has measured its box. */
export function nearestTarget(
  targets: ReadonlyMap<string, SlideTarget>,
  at: number,
  axis: Axis,
): string | null {
  let hit: string | null = null;
  let gap = Number.POSITIVE_INFINITY;
  for (const [id, target] of targets) {
    const rect = target.rect();
    const away = rect ? Math.abs(at - axis.middle(rect)) : Number.POSITIVE_INFINITY;
    if (away < gap) {
      gap = away;
      hit = id;
    }
  }
  return hit;
}

/** What a slide does as the finger lands, travels, lifts, or loses the touch. */
export interface SlideSteps {
  grab(): void;
  drag(drag: Drag): void;
  drop(): void;
  cancel(): void;
}

/** The handlers of a slide along `axis`, in the shape a pan responder takes:
 *  it claims a move that runs along the axis past the slop, and keeps the touch
 *  once it has it, so no ancestor scroll view takes it back. */
export interface SlideConfig {
  onMoveShouldSetPanResponderCapture(event: unknown, gesture: Drag): boolean;
  onPanResponderGrant(): void;
  onPanResponderMove(event: unknown, gesture: Drag): void;
  onPanResponderTerminationRequest(): boolean;
  onPanResponderRelease(): void;
  onPanResponderTerminate(): void;
}

/** The handlers of a slide along `axis` that hand each step to `on`. */
export function slideConfig(axis: Axis, on: SlideSteps): SlideConfig {
  return {
    onMoveShouldSetPanResponderCapture: (_event, gesture) => axis.claims(gesture),
    onPanResponderGrant: () => on.grab(),
    onPanResponderMove: (_event, gesture) => on.drag(gesture),
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: () => on.drop(),
    onPanResponderTerminate: () => on.cancel(),
  };
}

/** The pan responder of a slide along `axis`. */
export function slideResponder(axis: Axis, on: SlideSteps): PanResponderInstance {
  return PanResponder.create(slideConfig(axis, on));
}

/** Where a sliding finger is, and what it can land on. */
export interface SlideAt {
  targets: ReadonlyMap<string, SlideTarget>;
  drag: Drag;
  origin: number | null;
  zoom: number;
  axis: Axis;
}

/** The target under a sliding finger, its distance from where the capsule
 *  starts taken back to the app's own points; null until the capsule knows
 *  where it starts. */
export function slideTarget({
  targets,
  drag,
  origin,
  zoom,
  axis,
}: Readonly<SlideAt>): string | null {
  if (origin === null) {
    return null;
  }
  return nearestTarget(targets, (axis.along(drag) - origin) / zoom, axis);
}

/** The part of a capsule's native view or DOM node its slide measures. */
export interface Measurable {
  getBoundingClientRect?: () => Edge;
  measureInWindow(found: (x: number, y: number) => void): void;
}

const scrolled = (offset: number) => (Number.isFinite(offset) ? offset : 0);

/** Hands `found` where the capsule starts along `axis`: from its box, with the
 *  page's scroll where there is a page, else from the window. */
export function measureStart(
  node: Measurable | null,
  axis: Axis,
  found: (start: number) => void,
): void {
  if (node?.getBoundingClientRect) {
    const box = node.getBoundingClientRect();
    found(
      axis.start({
        left: box.left + scrolled(globalThis.scrollX),
        top: box.top + scrolled(globalThis.scrollY),
      }),
    );
    return;
  }
  node?.measureInWindow((x, y) => found(axis.start({ left: x, top: y })));
}
