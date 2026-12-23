import { Box, styles, useStyles, useTheme } from '@kromatv/ui/kit';
import { type ColorToken, nestedRadius } from '@kromatv/ui/tokens';
import type { ReactNode } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import {
  BEZEL,
  canRotate,
  frameScale,
  hairline,
  type Size,
  VIEWPORTS,
  type ViewportName,
} from '../story/viewport';
import { StageCaption } from './stage-caption.component';

interface DeviceFrameProps {
  viewport: ViewportName;
  device: Size;
  surface: ColorToken;
  pad: number;
  inset: number;
  area: Size;
  onLayout: (event: LayoutChangeEvent) => void;
  children: ReactNode;
}

/** A device around the component, scaled down to the room there is. */
function DeviceFrame(props: Readonly<DeviceFrameProps>) {
  const { viewport, device, inset, area, onLayout } = props;
  const scale = frameScale(area, device);
  return (
    <Box flex>
      <Box row align="center" px={Math.round(inset * 0.75)} pt={12}>
        <StageCaption parts={captionOf({ viewport, device, scale })} />
      </Box>
      {/* Measured here and not on the column above: the caption has a height,
          and counting it as room for the frame oversizes the frame. */}
      <Box flex center overflow="hidden" onLayout={onLayout}>
        <Casing {...props} scale={scale} />
      </Box>
    </Box>
  );
}

type CasingProps = Omit<DeviceFrameProps, 'viewport'> & { scale: number };

// The casing marks where the viewport starts even when the stage is set to the
// same surface as the page behind it.
function Casing({ device, scale, surface, pad, children }: Readonly<CasingProps>) {
  const s = useStyles(sDefinition);
  const theme = useTheme();
  const borderWidth = hairline(scale);
  return (
    <Box
      bg="surface3"
      p={BEZEL}
      radius={nestedRadius(theme.radius.lg, -BEZEL)}
      style={[s.case, { transform: [{ scale }], borderWidth }]}
    >
      <Box
        w={device.width}
        h={device.height}
        bg={surface}
        overflow="hidden"
        p={pad}
        radius="lg"
        style={[s.screen, { borderWidth }]}
      >
        {children}
      </Box>
    </Box>
  );
}

interface Framed {
  viewport: ViewportName;
  device: Size;
  scale: number;
}

function captionOf({ viewport, device, scale }: Framed): (string | null)[] {
  const orientation = device.width > device.height ? 'landscape' : 'portrait';
  return [
    VIEWPORTS[viewport]?.label ?? viewport,
    `${device.width} × ${device.height}`,
    canRotate(viewport) ? orientation : null,
    scale < 1 ? `${Math.round(scale * 100)}%` : null,
  ];
}

const sDefinition = styles({
  case: { borderColor: 'borderStrong', shadow: 'pop' },
  screen: { borderColor: 'border' },
});

export { DeviceFrame };
