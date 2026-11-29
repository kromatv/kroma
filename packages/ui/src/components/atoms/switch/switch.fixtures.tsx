import { useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import { ListRow, type ListRowRootProps, type RowGround } from '#ui/components/molecules/list-row';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { SwitchFace, type SwitchSize } from './switch.component';

const SWITCH: ListRowRootProps['role'] = 'switch';

interface SwitchRowProps {
  label: string;
  hint?: string;
  defaultChecked?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  face?: 'leading' | 'trailing';
  size?: SwitchSize;
  ground?: RowGround;
}

/** A setting whose whole row is the switch: one stop, the face at either end. */
export function SwitchRow({
  label,
  hint,
  defaultChecked = false,
  face = 'trailing',
  size,
  invalid,
  ...row
}: Readonly<SwitchRowProps>) {
  const s = useStyles(sDefinition);
  const [on, setOn] = useState(defaultChecked);
  const mark = <SwitchFace checked={on} size={size} invalid={invalid} />;
  return (
    <ListRow.Root
      {...row}
      size={size}
      role={SWITCH}
      checked={on}
      chevron={false}
      onPress={() => setOn(!on)}
      style={row.disabled ? s.faded : undefined}
    >
      {face === 'leading' ? <ListRow.Leading>{mark}</ListRow.Leading> : null}
      <ListRow.Label>{label}</ListRow.Label>
      {hint ? <ListRow.Hint>{hint}</ListRow.Hint> : null}
      {face === 'trailing' ? <ListRow.Trailing>{mark}</ListRow.Trailing> : null}
    </ListRow.Root>
  );
}

const FOCUS_MODE = 'Focus is shared across devices, and turns off when you leave the app.';

export function Description() {
  return (
    <Box w={384} self="center">
      <SwitchRow label="Share across devices" hint={FOCUS_MODE} />
    </Box>
  );
}

export function ChoiceCard() {
  return (
    <Box w={384} self="center" gap={12}>
      <SwitchRow ground="surface" label="Share across devices" hint={FOCUS_MODE} />
      <SwitchRow
        ground="surface"
        label="Enable notifications"
        hint="Receive notifications when focus mode is enabled or disabled."
        defaultChecked
      />
    </Box>
  );
}

export function Invalid() {
  return (
    <Box w={384} self="center">
      <SwitchRow
        label="Accept terms and conditions"
        hint="You must accept the terms and conditions to continue."
        invalid
      />
    </Box>
  );
}

export function Sizes() {
  return (
    <Box w={240} self="center" gap={12}>
      <SwitchRow face="leading" size="sm" label="Small" />
      <SwitchRow face="leading" size="tv" label="TV" />
    </Box>
  );
}

const sDefinition = styles({
  faded: { opacity: 0.5 },
});
