import { useCallback, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import type { Size } from '../story/viewport';

/** The size its node was last laid out at, zero until then, and the `onLayout`
 * to give it. The same size twice is no change: `onLayout` fires on every
 * commit under the node, and setting it again would render in a loop. */
function useMeasuredSize(): [Size, (event: LayoutChangeEvent) => void] {
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
  }, []);
  return [size, onLayout];
}

export { useMeasuredSize };
