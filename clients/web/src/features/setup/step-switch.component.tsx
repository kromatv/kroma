import { type IconName, ListRow, Switch } from '@kromatv/ui/kit';

interface StepSwitchProps {
  icon: IconName;
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

/** The one switch of a step that asks a yes or a no. */
export function StepSwitch({ icon, label, checked, onCheckedChange }: Readonly<StepSwitchProps>) {
  return (
    <ListRow.Group>
      <ListRow.Root icon={icon} label={label} chevron={false}>
        <ListRow.Label>{label}</ListRow.Label>
        <ListRow.Trailing>
          <Switch checked={checked} onCheckedChange={onCheckedChange} label={label} />
        </ListRow.Trailing>
      </ListRow.Root>
    </ListRow.Group>
  );
}
