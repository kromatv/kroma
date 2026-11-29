import { useState } from 'react';

import { Box } from '#ui/components/atoms/box';

import { Text } from '#ui/components/atoms/text';

import { Radio } from './radio.component';

export const MODES = [
  { value: 'auto', label: 'Auto' },
  { value: 'direct', label: 'Direct play' },
  { value: 'transcode', label: 'Transcode' },
];

interface Option {
  value: string;
  label: string;
}

interface GroupProps {
  label: string;
  options: readonly Option[];
  start: string;
  size?: 'sm' | 'tv';
}

function Group({ label, options, start, size }: Readonly<GroupProps>) {
  const [picked, setPicked] = useState(start);
  return (
    <Box gap={14} role="radiogroup" accessibilityLabel={label}>
      {options.map((m) => (
        <Box key={m.value} row align="center" gap={10}>
          <Radio
            size={size}
            label={m.label}
            checked={picked === m.value}
            onValueChange={() => setPicked(m.value)}
          />
          <Text variant="body" color={picked === m.value ? 'text' : 'textMuted'}>
            {m.label}
          </Text>
        </Box>
      ))}
    </Box>
  );
}

export function Demo({ size }: Readonly<{ size?: 'sm' | 'tv' }>) {
  return <Group label="Playback mode" options={MODES} start="auto" size={size} />;
}

const SPACING = [
  { value: 'default', label: 'Default' },
  { value: 'comfortable', label: 'Comfortable' },
  { value: 'compact', label: 'Compact' },
];

export function Spacing() {
  return (
    <Box self="center">
      <Group label="Spacing" options={SPACING} start="comfortable" />
    </Box>
  );
}
