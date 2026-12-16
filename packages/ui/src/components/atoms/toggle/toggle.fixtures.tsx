import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { Toggle, type ToggleVariant } from './toggle.component';

export function Bookmark({
  variant = 'outline',
  size = 'sm',
}: Readonly<{ variant?: ToggleVariant; size?: ControlSize }>) {
  const [pressed, setPressed] = useState(false);
  return (
    <Toggle
      variant={variant}
      size={size}
      pressed={pressed}
      onPressedChange={setPressed}
      icon={pressed ? 'bookmark-filled' : 'bookmark'}
    >
      Bookmark
    </Toggle>
  );
}

export function Outline() {
  return (
    <Box row wrap align="center" gap={8}>
      <Toggle variant="outline" icon="italic">
        Italic
      </Toggle>
      <Toggle variant="outline" icon="bold">
        Bold
      </Toggle>
    </Box>
  );
}

export function WithText() {
  return <Toggle icon="italic">Italic</Toggle>;
}

export function Sizes() {
  return (
    <Box row wrap align="center" gap={8}>
      <Toggle variant="outline" size="sm">
        Small
      </Toggle>
      <Toggle variant="outline" size="md">
        Default
      </Toggle>
      <Toggle variant="outline" size="tv">
        Large
      </Toggle>
    </Box>
  );
}

export function Disabled() {
  return (
    <Box row wrap align="center" gap={8}>
      <Toggle disabled>Disabled</Toggle>
      <Toggle variant="outline" disabled>
        Disabled
      </Toggle>
    </Box>
  );
}
