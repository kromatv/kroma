import { webWindow } from '../dom/dom';

interface Ring {
  element: HTMLElement;
  reach: number;
}

const LIFTED = '1';
const SEARCH = 4;
const NO_STOP = () => undefined;

const px = (value: string): number => Number.parseFloat(value) || 0;

function ringNear(start: Element | null, view: Window): Ring | null {
  let element = start;
  for (let step = 0; step < SEARCH && element instanceof HTMLElement; step += 1) {
    const style = view.getComputedStyle(element);
    if (style.outlineStyle !== 'none' && px(style.outlineWidth) > 0) {
      const reach = px(style.outlineOffset) + px(style.outlineWidth);
      return reach > 0 ? { element, reach } : null;
    }
    element = element.parentElement;
  }
  return null;
}

function holds(outer: DOMRect, inner: DOMRect, reach: number): boolean {
  return (
    outer.left <= inner.left - reach &&
    outer.top <= inner.top - reach &&
    outer.right >= inner.right + reach &&
    outer.bottom >= inner.bottom + reach
  );
}

function liftable(element: HTMLElement, view: Window, lifted: ReadonlySet<HTMLElement>): boolean {
  if (lifted.has(element)) {
    return true;
  }
  return element.style.zIndex === '' && view.getComputedStyle(element).zIndex === '0';
}

function pathOut(ring: Ring, view: Window, lifted: ReadonlySet<HTMLElement>): HTMLElement[] {
  const drawn = ring.element.getBoundingClientRect();
  const path: HTMLElement[] = [];
  let element: HTMLElement | null = ring.element;
  while (element && element !== view.document.body) {
    if (element !== ring.element && holds(element.getBoundingClientRect(), drawn, ring.reach)) {
      break;
    }
    if (liftable(element, view, lifted)) {
      path.push(element);
    }
    element = element.parentElement;
  }
  return path;
}

function createLifter(view: Window) {
  let lifted = new Set<HTMLElement>();
  const lower = (keep: ReadonlySet<HTMLElement>) => {
    for (const element of lifted) {
      if (!keep.has(element)) {
        element.style.zIndex = '';
      }
    }
  };
  return {
    settle() {
      const ring = ringNear(view.document.activeElement, view);
      const next = new Set(ring ? pathOut(ring, view, lifted) : []);
      lower(next);
      for (const element of next) {
        element.style.zIndex = LIFTED;
      }
      lifted = next;
    },
    reset() {
      lower(new Set());
      lifted = new Set();
    },
  };
}

const KINDS = ['focusin', 'focusout', 'keydown', 'pointerdown'] as const;

function listen(view: Window): () => void {
  const lifter = createLifter(view);
  let frame = 0;
  const schedule = () => {
    if (frame === 0) {
      frame = view.requestAnimationFrame(() => {
        frame = 0;
        lifter.settle();
      });
    }
  };
  for (const kind of KINDS) {
    view.addEventListener(kind, schedule, true);
  }
  return () => {
    for (const kind of KINDS) {
      view.removeEventListener(kind, schedule, true);
    }
    view.cancelAnimationFrame(frame);
    lifter.reset();
  };
}

/** Keeps the focus ring above the views it reaches out of. React Native Web
 *  makes every view a stacking context, so a ring standing off a field in one
 *  row is painted under the next row; while a ring shows, each plain view it
 *  pokes out of rises one step, up to the first that holds it whole. */
export function createRingLift() {
  let holders = 0;
  let stop: () => void = NO_STOP;
  return {
    retain(): () => void {
      const view = webWindow();
      if (!view) {
        return NO_STOP;
      }
      holders += 1;
      if (holders === 1) {
        stop = listen(view);
      }
      let released = false;
      return () => {
        if (released) {
          return;
        }
        released = true;
        holders -= 1;
        if (holders === 0) {
          stop();
        }
      };
    },
  };
}
