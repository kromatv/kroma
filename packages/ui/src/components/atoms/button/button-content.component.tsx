import type { ReactNode } from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Icon, type IconName, type IconProps } from '#ui/components/atoms/icon';
import { Spinner } from '#ui/components/atoms/spinner';
import { Text } from '#ui/components/atoms/text';
import { CONTENT_GAP } from './button-variants';

interface DimmableProps {
  dim: boolean;
  children: ReactNode;
}

/** The ink of a disabled button, faded as one group: the strokes of an icon
 *  never paint twice, and the fill keeps its alpha for the frost under it. */
export function Dimmable({ dim, children }: Readonly<DimmableProps>) {
  if (!dim) {
    return children;
  }
  return (
    <Box row center gap={CONTENT_GAP} opacity={0.5}>
      {children}
    </Box>
  );
}

interface ButtonContentProps {
  slots: { icon: Pick<IconProps, 'color' | 'size'>; label: StyleProp<TextStyle> };
  icon?: IconName;
  iconRight?: IconName;
  label?: string;
  loading: boolean;
  children?: ReactNode;
}

const glyph = (name: IconName | undefined, look: ButtonContentProps['slots']['icon']) =>
  name ? <Icon name={name} {...look} /> : null;

/** What a button says. Busy, a spinner takes the place of the leading glyph, so
 *  nothing moves when the press resolves. */
export function ButtonContent({ slots, label, children, ...row }: Readonly<ButtonContentProps>) {
  return (
    <>
      {row.loading ? <Spinner {...slots.icon} /> : glyph(row.icon, slots.icon)}
      {label === undefined ? null : <Text style={slots.label}>{label}</Text>}
      {children}
      {glyph(row.iconRight, slots.icon)}
    </>
  );
}
