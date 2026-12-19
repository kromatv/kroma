import { useWindowZoom } from '@kromatv/ui/kit';
import { type ReactNode, useMemo } from 'react';
import {
  SafeAreaFrameContext,
  SafeAreaInsetsContext,
  useSafeAreaFrame,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';

function ZoomedInsets({ zoom, children }: Readonly<{ zoom: number; children: ReactNode }>) {
  const insets = useSafeAreaInsets();
  const frame = useSafeAreaFrame();
  const shrunk = useMemo(
    () => ({
      insets: {
        top: insets.top / zoom,
        right: insets.right / zoom,
        bottom: insets.bottom / zoom,
        left: insets.left / zoom,
      },
      frame: {
        x: frame.x / zoom,
        y: frame.y / zoom,
        width: frame.width / zoom,
        height: frame.height / zoom,
      },
    }),
    [insets, frame, zoom],
  );
  return (
    <SafeAreaFrameContext value={shrunk.frame}>
      <SafeAreaInsetsContext value={shrunk.insets}>{children}</SafeAreaInsetsContext>
    </SafeAreaFrameContext>
  );
}

/** Hands the screens the system's insets in the app's own points: a zoomed
 *  window measures them in the window's, which the zoom would draw larger. */
export function ZoomedSafeArea({ children }: Readonly<{ children: ReactNode }>) {
  const zoom = useWindowZoom();
  return zoom === 1 ? children : <ZoomedInsets zoom={zoom}>{children}</ZoomedInsets>;
}
