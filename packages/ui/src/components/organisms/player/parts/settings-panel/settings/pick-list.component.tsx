import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { useStyles } from '#ui/core';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { panel } from './panel-style';
import { usePanelText } from './panel-text.hook';
import { SelectRow } from './select-row.component';

export interface Picking<V> {
  current: V;
  onSelect: (value: V) => void;
  /** Return to the settings menu, which every pick does. */
  onBack: () => void;
}

interface PickListProps<V> extends Picking<V> {
  options: readonly { value: V; label: string; sub?: string }[];
  /** What the choice does, under the list. */
  hint?: string;
}

/** One value out of a list, opened on the current one. */
export function PickList<V extends string | number>({
  hint,
  ...picking
}: Readonly<PickListProps<V>>) {
  const text = usePanelText();

  if (!hint) {
    return <Options {...picking} />;
  }
  return (
    <Box>
      <Options {...picking} />
      <Text style={text.hint}>{hint}</Text>
    </Box>
  );
}

function Options<V extends string | number>({
  options,
  current,
  onSelect,
  onBack,
}: Readonly<PickListProps<V>>) {
  const s = useStyles(panel);

  return (
    <FocusColumn style={s.panelList}>
      {options.map(({ value, label, sub }) => (
        <SelectRow
          key={value}
          label={label}
          sub={sub}
          selected={value === current}
          onActivate={() => {
            onSelect(value);
            onBack();
          }}
        />
      ))}
    </FocusColumn>
  );
}
