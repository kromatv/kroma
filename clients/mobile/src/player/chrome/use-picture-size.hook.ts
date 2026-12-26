import { useState } from 'react';
import { type LayoutChangeEvent, useWindowDimensions } from 'react-native';

/** The size of the picture once `onLayout` has measured it, the window's until
 * then. */
export function usePictureSize() {
  const window = useWindowDimensions();
  const [measured, setMeasured] = useState({ width: 0, height: 0 });
  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    const { width, height } = nativeEvent.layout;
    setMeasured((current) =>
      current.width === width && current.height === height ? current : { width, height },
    );
  };
  return {
    width: measured.width || window.width,
    height: measured.height || window.height,
    onLayout,
  };
}
