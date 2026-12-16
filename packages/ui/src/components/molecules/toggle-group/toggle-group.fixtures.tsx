import { Box } from '#ui/components/atoms/box';
import type { ToggleVariant } from '#ui/components/atoms/toggle';
import type { ControlSize } from '#ui/lib/field/field-shell';
import type { GroupOrientation } from '#ui/lib/parts/group-shape';
import { ToggleGroup } from './toggle-group.component';

interface FormattingProps {
  variant?: ToggleVariant;
  size?: ControlSize;
  orientation?: GroupOrientation;
  disabled?: boolean;
}

export function Formatting({ variant, size, orientation, disabled }: Readonly<FormattingProps>) {
  return (
    <ToggleGroup.Root
      label="Text formatting"
      variant={variant}
      size={size}
      orientation={orientation}
      disabled={disabled}
    >
      <ToggleGroup.Item value="bold" icon="bold" label="Bold" />
      <ToggleGroup.Item value="italic" icon="italic" label="Italic" />
      <ToggleGroup.Item value="underline" icon="underline" label="Underline" />
    </ToggleGroup.Root>
  );
}

function Sides({ size, gap }: Readonly<{ size?: ControlSize; gap?: number }>) {
  return (
    <ToggleGroup.Root
      label="Borders"
      variant="outline"
      size={size}
      gap={gap}
      defaultValue={['top']}
    >
      <ToggleGroup.Item value="top">Top</ToggleGroup.Item>
      <ToggleGroup.Item value="bottom">Bottom</ToggleGroup.Item>
      <ToggleGroup.Item value="left">Left</ToggleGroup.Item>
      <ToggleGroup.Item value="right">Right</ToggleGroup.Item>
    </ToggleGroup.Root>
  );
}

export function Sizes() {
  return (
    <Box gap={16} align="flex-start">
      <Sides size="sm" />
      <Sides size="md" />
    </Box>
  );
}

export function Spacing() {
  return <Sides size="sm" gap={8} />;
}

export function Vertical() {
  return (
    <ToggleGroup.Root
      label="Text formatting"
      orientation="vertical"
      gap={4}
      defaultValue={['bold', 'italic']}
    >
      <ToggleGroup.Item value="bold" icon="bold" label="Bold" />
      <ToggleGroup.Item value="italic" icon="italic" label="Italic" />
      <ToggleGroup.Item value="underline" icon="underline" label="Underline" />
    </ToggleGroup.Root>
  );
}

export function Disabled() {
  return <Formatting disabled />;
}
