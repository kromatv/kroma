import { useState } from 'react';
import { Dimensions, type LayoutChangeEvent } from 'react-native';

interface GridBox {
  width: number;
  height: number;
  onLayout: (event: LayoutChangeEvent) => void;
}

/** The grid's own box: `width` is 0 and `height` the screen's until it is measured. */
export function useGridBox(): GridBox {
  const [screen] = useState(() => Dimensions.get('window').height);
  const [box, setBox] = useState({ width: 0, height: 0 });

  const onLayout = (event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout;
    const next = { width: Math.round(measured.width), height: Math.round(measured.height) };
    setBox((current) =>
      current.width === next.width && current.height === next.height ? current : next,
    );
  };

  return { width: box.width, height: box.height || screen, onLayout };
}
