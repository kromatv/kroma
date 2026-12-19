import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { useWindowZoom, WindowZoomContext } from './window-zoom';

interface WindowZoomProps {
  /** The factor given to `zoomWindow`, at the app's root. Left out, the one
   *  around it: inside a native modal, which the root's does not reach. */
  by?: number;
  children?: ReactNode;
}

function ZoomCanvas({ zoom, children }: Readonly<{ zoom: number; children?: ReactNode }>) {
  const s = useStyles(sDefinition);
  const scope = useStyleScope();
  const { width, height } = useWindowDimensions();
  const canvas = sharedStyle(
    `window-zoom:${width}x${height}@${zoom}`,
    { w: width, h: height, transform: [{ scale: zoom }] },
    scope,
  );
  return (
    <View style={s.viewport}>
      <View style={canvas}>{children}</View>
    </View>
  );
}

/** Lays its children out at the window `zoomWindow` shrank and scales them
 *  back up to fill the real one. Draws nothing of its own while the window is
 *  not zoomed. One goes at the app's root, and one inside every native modal. */
export function WindowZoom({ by, children }: Readonly<WindowZoomProps>) {
  const around = useWindowZoom();
  const zoom = by ?? around;
  const content = zoom === 1 ? children : <ZoomCanvas zoom={zoom}>{children}</ZoomCanvas>;
  return <WindowZoomContext value={zoom}>{content}</WindowZoomContext>;
}

const sDefinition = styles({
  viewport: { flex: true, center: true, overflow: 'hidden' },
});

export type { WindowZoomProps };
