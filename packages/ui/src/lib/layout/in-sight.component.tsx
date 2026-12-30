import { useEffect, useEffectEvent, useRef } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { isInSight } from './sight';
import { useWindowZoom } from './window-zoom';

const LOOK_EVERY_MS = 500;

function useLook(told: (inSight: boolean) => void) {
  const held = useRef<View>(null);
  const { width, height } = useWindowDimensions();
  const zoom = useWindowZoom();
  const room = { width: width * zoom, height: height * zoom };
  const look = useEffectEvent(() =>
    held.current?.measureInWindow((...box) => {
      const [x, y, wide, tall] = box;
      told(isInSight({ x, y, width: wide, height: tall }, room));
    }),
  );

  useEffect(() => {
    look();
    const looking = setInterval(() => look(), LOOK_EVERY_MS);
    return () => clearInterval(looking);
  }, []);

  return held;
}

export interface InSightProps {
  /** Told whether half of the parent shows in the window. */
  onChange: (inSight: boolean) => void;
}

/** Covers its parent, draws nothing, and says whether the parent can be seen.
 *  One the platform cannot measure counts as seen. */
export function InSight({ onChange }: Readonly<InSightProps>) {
  return (
    <View
      ref={useLook(onChange)}
      collapsable={false}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    />
  );
}
