import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Text } from '#ui/components/atoms/text';
import { IconOk } from '#ui/components/organisms/player/parts/icons.component';
import { style, useStyles } from '#ui/core';
import { panel, ROW_FOCUS } from './panel-style';
import { usePanelText } from './panel-text.hook';

const MIN_W = style({ minWidth: 0 });

interface SelectRowProps {
  label: string;
  sub?: string;
  selected?: boolean;
  /** Where the list opens. Default: the selected row. */
  autoFocus?: boolean;
  onActivate: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
}

/**
 * One row of a settings sub-list (Quality / Audio / Subtitles / Speed / audio
 * filter): a label, an optional sub-line, an accent check when it is the current
 * value, and an optional trailing control. One control the remote walks like any
 * other; the list it sits in opens on the current value.
 */
export function SelectRow({
  label,
  sub,
  selected = false,
  autoFocus = selected,
  onActivate,
  leading,
  trailing,
}: Readonly<SelectRowProps>) {
  const s = useStyles(panel);
  const text = usePanelText();

  return (
    <Focusable
      label={label}
      selected={selected}
      autoFocus={autoFocus}
      onPress={onActivate}
      states={ROW_FOCUS}
      style={s.selectRow}
    >
      {leading}
      <Box flex style={MIN_W}>
        <Text style={text.label}>{label}</Text>
        {sub === undefined ? null : <Text style={text.value}>{sub}</Text>}
      </Box>
      {trailing}
      {selected ? <IconOk size={24} color="accentText" /> : null}
    </Focusable>
  );
}
