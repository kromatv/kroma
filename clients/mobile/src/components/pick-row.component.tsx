import { Icon, ListRow } from '@kromatv/ui/kit';

const NAME_LINES = 4;

interface PickRowProps {
  label: string;
  selected: boolean;
  disabled?: boolean;
  /** Why it cannot be picked, or what it waits for. */
  note?: string;
  onPress(): void;
}

/** One answer of a list where one is picked, with a check on the picked one. */
export function PickRow({ label, note, selected, ...control }: Readonly<PickRowProps>) {
  const spoken = note ? `${label}, ${note}` : label;
  return (
    <ListRow.Root {...control} label={spoken} selected={selected} chevron={false}>
      <ListRow.Label lines={NAME_LINES}>{label}</ListRow.Label>
      {note ? <ListRow.Hint>{note}</ListRow.Hint> : null}
      {selected ? (
        <ListRow.Trailing>
          <Icon name="check" size={20} thickness={2.4} color="accentText" />
        </ListRow.Trailing>
      ) : null}
    </ListRow.Root>
  );
}
