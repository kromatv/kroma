import { type RefObject, useCallback, useLayoutEffect, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import type { AnchorRect } from '#ui/lib/popup/anchor';
import { followWindow, measureAnchor, viewport } from '#ui/lib/popup/anchored-panel';
import { useDirection } from '#ui/lib/language/direction';
import type { Size } from '#ui/lib/layout/size';
import { useWindowZoom } from '#ui/lib/layout/window-zoom';
import {
  type AnchorAlign,
  type AnchorPoint,
  type AnchorSide,
  placeBeside,
} from '#ui/lib/popup/place-beside';

/** What {@link useBesidePlacement} answers. */
export interface BesidePlacement {
  /** Null until the trigger and the popup have both been measured. */
  point: AnchorPoint | null;
  /** For the popup's own box, so a popup whose size changes is placed again. */
  onLayout: (event: LayoutChangeEvent) => void;
}

function laidOut({ left, top, width, height }: AnchorRect, zoom: number): AnchorRect {
  return { left: left / zoom, top: top / zoom, width: width / zoom, height: height / zoom };
}

function useMeasured(anchor: RefObject<unknown>, popup?: RefObject<unknown>) {
  const zoom = useWindowZoom();
  const [trigger, setTrigger] = useState<AnchorRect | null>(null);
  const [size, setSize] = useState<Size | null>(null);
  useLayoutEffect(() => {
    let live = true;
    const stop = followWindow(() => {
      measureAnchor(anchor, (rect) => {
        if (live) {
          setTrigger(laidOut(rect, zoom));
        }
      });
      if (popup) {
        measureAnchor(popup, (rect) => {
          if (live) {
            const { width, height } = laidOut(rect, zoom);
            setSize({ width, height });
          }
        });
      }
    });
    return () => {
      live = false;
      stop();
    };
  }, [anchor, popup, zoom]);
  return { trigger, size, setSize };
}

/** The box of the view behind `anchor`, in viewport coordinates, measured
 *  again when the window changes size or anything scrolls. Null until then. */
export function useAnchorRect(anchor: RefObject<unknown>): AnchorRect | null {
  return useMeasured(anchor).trigger;
}

/**
 * Where a popup goes beside its trigger, kept current while it is open: from
 * both boxes as measured, again when the window changes size or anything
 * scrolls, and whenever the popup's own size changes.
 */
export function useBesidePlacement(
  anchor: RefObject<unknown>,
  popup: RefObject<unknown>,
  at: { side: AnchorSide; align: AnchorAlign },
): BesidePlacement {
  const direction = useDirection();
  const { trigger, size, setSize } = useMeasured(anchor, popup);
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { width, height } = event.nativeEvent.layout;
      setSize({ width, height });
    },
    [setSize],
  );
  const point =
    trigger && size
      ? placeBeside(trigger, viewport(), { size, side: at.side, align: at.align, direction })
      : null;
  return { point, onLayout };
}
