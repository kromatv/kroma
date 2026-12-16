import type { DimensionValue } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { TextField } from '#ui/components/atoms/text-field';
import type { AnchorAlign, AnchorSide } from '#ui/lib/popup/place-beside';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';
import { Popover } from './popover.component';

function Dimension({
  label,
  value,
  labelWidth = '33%',
}: Readonly<{ label: string; value: string; labelWidth?: DimensionValue }>) {
  return (
    <Box row align="center" gap={16}>
      <Box w={labelWidth}>
        <Text variant="label">{label}</Text>
      </Box>
      <Box flex>
        <TextField label={label} defaultValue={value} size="sm" physicalKeyboard />
      </Box>
    </Box>
  );
}

function Heading() {
  return (
    <Popover.Header>
      <Popover.Title>Dimensions</Popover.Title>
      <Popover.Subtitle>Set the dimensions for the layer.</Popover.Subtitle>
    </Popover.Header>
  );
}

export function DimensionsPopover({
  side,
  align,
  presentation,
}: Readonly<{ side?: AnchorSide; align?: AnchorAlign; presentation?: SurfacePresentation }>) {
  return (
    <Popover.Root presentation={presentation}>
      <Popover.Trigger variant="outline" label="Open popover" />
      <Popover.Popup side={side} align={align} width="xs">
        <Heading />
        <Box gap={8}>
          <Dimension label="Width" value="100%" />
          <Dimension label="Max. width" value="300px" />
          <Dimension label="Height" value="25px" />
          <Dimension label="Max. height" value="none" />
        </Box>
      </Popover.Popup>
    </Popover.Root>
  );
}

export function FormPopover() {
  return (
    <Popover.Root presentation="panel">
      <Popover.Trigger variant="outline" label="Open Popover" />
      <Popover.Popup align="start" width="xs">
        <Heading />
        <Box gap={16}>
          <Dimension label="Width" value="100%" labelWidth="50%" />
          <Dimension label="Height" value="25px" labelWidth="50%" />
        </Box>
      </Popover.Popup>
    </Popover.Root>
  );
}
