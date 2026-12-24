import type { ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon } from '#ui/components/atoms/icon';
import { SwitchFace } from '#ui/components/atoms/switch';
import { Text } from '#ui/components/atoms/text';
import { style, useStyles } from '#ui/core';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import type { Entry } from './entries';
import { panel, ROW_FOCUS } from './panel-style';
import { usePanelText } from './panel-text.hook';

const MIN_W = style({ minWidth: 0 });
const NO_SHRINK = style({ flexShrink: 0 });

interface MenuRowProps {
  entry: Entry;
  autoFocus: boolean;
  /** Placement only (the menu uses it to open a gap between two groups of
   *  rows). The row's own look stays here. */
  style?: ViewStyle;
}

/**
 * A settings main-menu row: leading icon + label (+ current value), then a
 * chevron (navigates into a sub-view) or an on/off switch (Statistics).
 * The whole row is one control the remote walks like any other; OK or a click
 * activates it (§15).
 */
export function MenuRow({ entry, autoFocus, style: placement }: Readonly<MenuRowProps>) {
  const s = useStyles(panel);
  const text = usePanelText();
  const tv = useEntryDefaults().size === 'tv';
  const { icon, label, value, on, activate } = entry;

  return (
    <Focusable
      role={on === undefined ? 'button' : 'switch'}
      label={label}
      checked={on}
      autoFocus={autoFocus}
      onPress={activate}
      states={ROW_FOCUS}
      style={[s.menuRow, placement]}
    >
      {icon}
      <Box flex style={MIN_W}>
        <Text style={text.strong}>{label}</Text>
        {value === undefined ? null : <Text style={text.value}>{value}</Text>}
      </Box>
      {/* The KIT's switch face, not a lookalike: the row is the control, so it
          renders the atom's visuals without its `Focusable`. */}
      {on === undefined ? (
        <Icon name="chevron-right" size={23} thickness={2.2} />
      ) : (
        <SwitchFace checked={on} size={tv ? 'tv' : 'sm'} style={NO_SHRINK} />
      )}
    </Focusable>
  );
}
