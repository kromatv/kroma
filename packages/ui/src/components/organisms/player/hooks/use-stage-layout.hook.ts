import { useMemo, useState } from 'react';
import { Dimensions } from 'react-native';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import {
  type ChromeMetrics,
  chromeMetrics,
  type PanelGeometry,
  panelGeometry,
} from '../lib/metrics';
import { controlOrder } from '../lib/nav';
import type { PlayerFlags } from '../types';

interface Size {
  width: number;
  height: number;
}

interface Measured {
  nativeEvent: { layout: Size };
}

export interface StageLayout {
  stageSize: Size;
  onStageLayout: (e: Measured) => void;
  /** 0 until the transport first measured itself. */
  transportHeight: number;
  onTransportLayout: (e: Measured) => void;
  metrics: ChromeMetrics;
  panel: PanelGeometry;
}

const sameSize = (a: Size, b: Size) => a.width === b.width && a.height === b.height;

function measured(e: Measured): Size {
  const { width, height } = e.nativeEvent.layout;
  return { width: Math.round(width), height: Math.round(height) };
}

/** The room the chrome has and how it fits: the stage and the transport as their own
 *  layout reports them, the control row and the settings panel that go in them. */
export function useStageLayout(opts: { flags: PlayerFlags; hasNext: boolean }): StageLayout {
  const { flags, hasNext } = opts;
  // Seeded from the window so the first frame is not measured at zero. Read once
  // rather than through `useWindowDimensions`, which would subscribe to every resize.
  const [stageSize, setStageSize] = useState<Size>(() => {
    const { width, height } = Dimensions.get('window');
    return { width, height };
  });
  const [transportHeight, setTransportHeight] = useState(0);

  const onStageLayout = (e: Measured) => {
    const next = measured(e);
    setStageSize((was) => (next.width <= 0 || sameSize(was, next) ? was : next));
  };
  const onTransportLayout = (e: Measured) => {
    const { height } = measured(e);
    setTransportHeight((was) => (height <= 0 ? was : height));
  };

  const row = useMemo(() => controlOrder(flags, hasNext), [flags, hasNext]);
  const tv = useEntryDefaults().size === 'tv';
  const metrics = useMemo(() => chromeMetrics(row, { ...stageSize, tv }), [row, stageSize, tv]);
  const panel = useMemo(() => panelGeometry(stageSize.width), [stageSize.width]);
  return { stageSize, onStageLayout, transportHeight, onTransportLayout, metrics, panel };
}
