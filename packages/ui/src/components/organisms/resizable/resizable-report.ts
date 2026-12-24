import type { ChangeDetails } from '#ui/lib/control';
import type { ResizableLayoutDetails } from './resizable-context';
import { sameLayout } from './resizable-layout';

type Layout = readonly number[];

type Tell = (layout: Layout, details: ResizableLayoutDetails) => void;

export interface LayoutReport {
  /** Whether `layout` is the one the caller heard last. */
  heard: (layout: Layout) => boolean;
  /** Tells the caller of a change of the control. One read back from the store
   *  is left to `follow`, once the group has fitted it. */
  tell: (layout: Layout | null, details: Pick<ChangeDetails, 'reason' | 'source'>) => void;
  /** Says that the drag which led to `layout` is over. */
  settle: (layout: Layout) => void;
  /** Tells the caller of a layout nobody asked for: the first one, and the one
   *  a narrower window leaves. */
  follow: (layout: Layout) => void;
}

/** What a group tells its caller of its layout, each layout once. */
export function createLayoutReport(tellCaller: Tell): LayoutReport {
  let last: { layout: Layout; committed: boolean } | null = null;

  const say: Tell = (layout, details) => {
    last = { layout, committed: details.committed };
    tellCaller(layout, details);
  };
  const heard = (layout: Layout) => last !== null && sameLayout(layout, last.layout);

  return {
    heard,
    tell: (layout, { reason, source }) => {
      if (layout !== null && reason !== 'restore') {
        say(layout, { committed: reason !== 'drag', user: source === 'user' });
      }
    },
    settle: (layout) => {
      if (last?.committed === false) {
        say(layout, { committed: true, user: true });
      }
    },
    follow: (layout) => {
      if (!heard(layout)) {
        say(layout, { committed: true, user: false });
      }
    },
  };
}
