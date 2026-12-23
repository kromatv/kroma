import type { ColorToken } from '@kromatv/ui/tokens';
import type { ReactNode } from 'react';
import type { StoryWidth } from '../story/story';
import { canRotate, frameSize, type ViewportName } from '../story/viewport';
import { DeviceFrame } from './device-frame.component';
import { useMeasuredSize } from './measured-size.hook';
import { StageCard } from './stage-card.component';

interface ViewportFrameProps {
  viewport: ViewportName;
  surface: ColorToken;
  pad: number;
  width?: StoryWidth;
  rotate?: boolean;
  inset?: number;
  children: ReactNode;
}

/** Where the component being inspected renders: on a card at its own size, or
 * inside the chosen device. Neither is ever drawn larger than life. */
function ViewportFrame({
  viewport,
  width,
  rotate = false,
  inset = 32,
  ...drawn
}: Readonly<ViewportFrameProps>) {
  const [area, onLayout] = useMeasuredSize();
  const device = frameSize(viewport, rotate && canRotate(viewport));
  const measured = { ...drawn, inset, area, onLayout };
  return device ? (
    <DeviceFrame viewport={viewport} device={device} {...measured} />
  ) : (
    <StageCard width={width} {...measured} />
  );
}

export { ViewportFrame };
