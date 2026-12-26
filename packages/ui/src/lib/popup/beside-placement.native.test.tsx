import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { WindowZoomContext } from '#ui/lib/layout/window-zoom';
import { ANCHOR_GAP } from './anchor';
import { useBesidePlacement } from './beside-placement.hook';

function viewAt(...box: [x: number, y: number, width: number, height: number]) {
  return {
    current: { measureInWindow: (into: (...at: typeof box) => void) => into(...box) },
  };
}

const TRIGGER = viewAt(400, 100, 40, 40);
const POPUP = viewAt(0, 0, 200, 60);

function hung(zoom: number) {
  const { result } = renderHook(
    () => useBesidePlacement(TRIGGER, POPUP, { side: 'bottom', align: 'start' }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <WindowZoomContext value={zoom}>{children}</WindowZoomContext>
      ),
    },
  );
  return result;
}

const placed = (zoom: number) => hung(zoom).current.point;

describe('a popup beside its trigger under Metro resolution', () => {
  it('hangs under the trigger the window measured', () => {
    expect(placed(1)).toEqual({ left: 400, top: 140 + ANCHOR_GAP });
  });

  it('is placed again when its own size changes', () => {
    const popup = hung(1);

    act(() => popup.current.onLayout({ nativeEvent: { layout: { width: 700, height: 60 } } }));

    expect(popup.current.point?.left).toBeLessThan(400);
  });

  it('is placed in the layout of a zoomed window, not in its pixels', () => {
    expect(placed(2)).toEqual({ left: 200, top: 70 + ANCHOR_GAP });
  });
});
