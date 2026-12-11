import { Box, Switch, Text } from '@kromatv/ui/kit';

interface SwitchRowProps {
  label: string;
  hint: string;
  on: boolean;
  onChange: (on: boolean) => void;
}

/** One choice of a backup dialog: its title and what it does, both wrapping
 *  on a narrow screen, beside the switch that turns it on or off. */
export function SwitchRow({ label, hint, on, onChange }: Readonly<SwitchRowProps>) {
  return (
    <Box row align="center" justify="space-between" gap={16}>
      <Box shrink={1} minW={0} gap={4}>
        <Text variant="label">{label}</Text>
        <Text variant="meta" color="textDim">
          {hint}
        </Text>
      </Box>
      <Switch checked={on} onCheckedChange={onChange} label={label} />
    </Box>
  );
}
